import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  FILTROS_CONSOLIDACION,
  normalizarFiltroConsolidacion,
  obtenerConsolidacion,
  soloPendientes,
  unidadesDe,
} from "@/lib/consolidacion";
import { crearExcelBonito, respuestaExcel } from "@/lib/exportar-excel";
import { puede, puedeVerModulo } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "gestion")) {
    return new Response("No autorizado", { status: 403 });
  }
  if (!puede(sesion.user.rol, "consolidacion.ver", sesion.user.modulosPermitidos)) return new Response("No autorizado", { status: 403 });

  const url = new URL(request.url);
  const filtro = normalizarFiltroConsolidacion(url.searchParams.get("estado") || undefined);
  const q = url.searchParams.get("q") || "";
  const { grupos } = await obtenerConsolidacion({ filtro, q });
  // Mismo filtro que la pantalla: lo que ya está gestionado o comprado se va
  // del archivo igual que se va de la vista.
  const visibles = soloPendientes(grupos);
  const nombreFiltro = FILTROS_CONSOLIDACION.find((opcion) => opcion.valor === filtro)?.etiqueta || "Aprobadas";
  const filas = visibles.flatMap((grupo) =>
    grupo.items.map((item) => {
      const folios = [...item.folios];
      // Un material puede venir de varios proveedores: se listan todos.
      const codigos = item.proveedores.map((p) => p.codigo).filter(Boolean).join(", ");
      const nombres = item.proveedores.map((p) => p.nombre).join(", ") || "Sin proveedor";
      return [
        codigos,
        nombres,
        item.material.codigo,
        item.material.nombre,
        unidadesDe(item.unidades),
        item.cantidad,
        folios.join(", "),
        folios.length > 1 ? `Consolidado de ${folios.length} órdenes` : "Una orden",
      ];
    })
  );
  const unidadesGeneral = visibles.reduce((suma, grupo) => suma + grupo.unidades, 0);

  const archivo = await crearExcelBonito({
    titulo: "Consolidación de compras",
    descripcion: `Fundación CAMO · Requisiciones ${nombreFiltro.toLowerCase()}`,
    nombreHoja: "Consolidación",
    columnas: [
      { header: "Código proveedor", width: 17 },
      { header: "Proveedor", width: 32 },
      { header: "Código material", width: 17 },
      { header: "Material", width: 32 },
      { header: "Unidad", width: 13 },
      { header: "Cantidad consolidada", width: 20, horizontal: "right", numFmt: "#,##0" },
      { header: "Folios de origen", width: 28 },
      { header: "Consolidación", width: 25, horizontal: "center" },
    ],
    filas,
    textoTotal: `Unidades consolidadas: ${unidadesGeneral}`,
    resaltar: (_fila, columna) => {
      if (columna === 7) {
        return { fondo: "FFF6EEDC", texto: "FF8A6114", negrita: true };
      }
      return undefined;
    },
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return respuestaExcel(archivo, `consolidacion-compras-${fecha}.xlsx`);
}
