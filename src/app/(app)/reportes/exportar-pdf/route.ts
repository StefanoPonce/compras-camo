import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { crearListadoPdf, type SeccionPdf } from "@/lib/exportar-pdf";
import { puede, puedeVerModulo } from "@/lib/permisos";
import { etiquetaFiltro, fecha, hoy, normalizarTipoReporte, nombreArchivoReporte, obtenerReporte, primerDiaDelMes, tituloReporte } from "@/lib/reportes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Descarga el reporte que se está viendo en pantalla como PDF, con los mismos
 * filtros (tipo de reporte, período y estados incluidos). Cada reporte tiene
 * dos tablas y las dos van en el mismo archivo, una debajo de la otra.
 */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "reportes")) {
    return new Response("No autorizado", { status: 403 });
  }
  if (!puede(sesion.user.rol, "reportes.ver")) return new Response("No autorizado", { status: 403 });

  const url = new URL(request.url);
  const desde = url.searchParams.get("desde") || primerDiaDelMes();
  const hasta = url.searchParams.get("hasta") || hoy();
  const estado = url.searchParams.get("estado") || "AR";
  const reporte = normalizarTipoReporte(url.searchParams.get("reporte"));
  // "insumos" y "comprados" van con las mismas dos tablas (por material y por
  // categoría); "gestionado" lleva las suyas (por estado y por proveedor).
  const esPorMaterial = reporte !== "gestionado";

  const datos = await obtenerReporte({ desde, hasta, estado, tipo: reporte });

  const titulo = tituloReporte(reporte);
  const subtitulo = `Fundación CAMO · Del ${fecha(desde)} al ${fecha(hasta)} · ${etiquetaFiltro(estado)}`;

  // Mismo orden que en pantalla: la primera tabla arriba, la segunda debajo.
  const principal = esPorMaterial
    ? {
        tabla:
          reporte === "comprados" ? "Compras realizadas por material" : "Insumos comprados por material",
        columnas: [
          { titulo: "Código", peso: 65 },
          { titulo: "Material", peso: 160 },
          { titulo: "Categoría", peso: 95 },
          { titulo: "Unidad", peso: 60 },
          { titulo: "Cantidad", peso: 60, alinear: "der" as const },
          { titulo: "Requisiciones", peso: 70, alinear: "der" as const },
        ],
        filas: datos.filasMaterial.map((m) => [
          m.material.codigo,
          m.material.nombre,
          m.material.categoria,
          m.unidades,
          m.cantidad,
          m.requisiciones,
        ]),
        nota: `Unidades compradas: ${datos.unidadesCompradas} · Materiales distintos: ${datos.filasMaterial.length} · Requisiciones: ${datos.ordenes.length}`,
      }
    : {
        tabla: "Requisiciones por estado",
        columnas: [
          { titulo: "Estado", peso: 110 },
          { titulo: "Requisiciones", peso: 90, alinear: "der" as const },
          { titulo: "Unidades", peso: 90, alinear: "der" as const },
        ],
        filas: datos.filasEstado.map((f) => [f.estado, f.cant, f.unidades]),
        nota: `Requisiciones incluidas: ${datos.ordenes.length} · Unidades en el período: ${datos.unidadesCompradas}`,
      };

  const porcentaje = (unidades: number) =>
    datos.unidadesCompradas ? Number(((unidades / datos.unidadesCompradas) * 100).toFixed(1)) : 0;

  const secciones: SeccionPdf[] = esPorMaterial
    ? [
        {
          titulo: "Por categoría de material",
          columnas: [
            { titulo: "Categoría", peso: 130 },
            { titulo: "Unidades compradas", peso: 90, alinear: "der" },
            { titulo: "Materiales distintos", peso: 90, alinear: "der" },
          ],
          filas: datos.filasCategoria.map((c) => [c.categoria, c.cantidad, c.materiales]),
          nota: `Unidades compradas: ${datos.unidadesCompradas}`,
        },
      ]
    : [
        {
          titulo: "Materiales por proveedor",
          columnas: [
            { titulo: "Proveedor", peso: 160 },
            { titulo: "Requisiciones", peso: 75, alinear: "der" },
            { titulo: "Materiales distintos", peso: 90, alinear: "der" },
            { titulo: "Unidades", peso: 65, alinear: "der" },
            { titulo: "% de las unidades", peso: 85, alinear: "der" },
          ],
          filas: datos.filasProveedor.map((p) => [
            p.nombre,
            p.ordenes,
            p.materiales,
            p.unidades,
            porcentaje(p.unidades),
          ]),
          // "Sin proveedor" son requisiciones a las que todavía hay que
          // asignarle proveedor: se marcan para que no se pierdan de vista
          // (mismo criterio que en pantalla y en el Excel).
          celda: (fila, columna, valor) =>
            columna === 0 && valor === "Sin proveedor"
              ? { fondo: "#F6E6DC", texto: "#8A6114", negrita: true }
              : undefined,
          nota: `Unidades en el período: ${datos.unidadesCompradas}`,
        },
      ];

  const bytes = await crearListadoPdf({
    titulo,
    tituloPrimeraTabla: principal.tabla,
    subtitulo,
    columnas: principal.columnas,
    filas: principal.filas,
    nota: principal.nota,
    secciones,
    pie: `Generado el ${new Date().toLocaleDateString("es-HN", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    })} · ${sesion.user.name || sesion.user.usuario}`,
  });

  const marca = new Date().toISOString().slice(0, 10);
  const nombre = `${nombreArchivoReporte(reporte)}-${marca}.pdf`;
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombre}"`,
    },
  });
}
