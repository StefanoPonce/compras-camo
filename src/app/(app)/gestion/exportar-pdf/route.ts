import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  FILTROS_CONSOLIDACION,
  normalizarFiltroConsolidacion,
  obtenerConsolidacion,
  soloPendientes,
  unidadesDe,
} from "@/lib/consolidacion";
import { crearListadoPdf } from "@/lib/exportar-pdf";
import { puede, puedeVerModulo } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Descarga la consolidación que se está viendo en pantalla como PDF, con los
 *  mismos filtros (estado y búsqueda) que la pantalla y el Excel. A diferencia
 *  del botón de imprimir —que depende del diálogo del navegador— el archivo se
 *  arma en el servidor y llega a la carpeta de descargas como cualquier otro
 *  archivo. Mismas columnas que el Excel. */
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

  const unidadesGeneral = visibles.reduce((suma, grupo) => suma + grupo.unidades, 0);
  const busqueda = q.trim();

  // Proveedores distintos que aparecen en toda la consolidación.
  const proveedoresVistos = new Set<number>();
  for (const grupo of visibles) {
    for (const item of grupo.items) {
      for (const p of item.proveedores) proveedoresVistos.add(p.id);
    }
  }

  const bytes = await crearListadoPdf({
    titulo: "Consolidación de compras",
    subtitulo: `Fundación CAMO · Requisiciones ${nombreFiltro.toLowerCase()}${
      busqueda ? ` · Búsqueda: "${busqueda}"` : ""
    } · generado el ${new Date().toLocaleDateString("es-HN", { day: "2-digit", month: "long", year: "numeric" })}`,
    columnas: [
      { titulo: "Código proveedor", peso: 70 },
      { titulo: "Proveedor", peso: 140 },
      { titulo: "Código material", peso: 70 },
      { titulo: "Material", peso: 140 },
      { titulo: "Unidad", peso: 50 },
      { titulo: "Cantidad consolidada", peso: 75, alinear: "der" },
      { titulo: "Folios de origen", peso: 120 },
      { titulo: "Consolidación", peso: 110, alinear: "centro" },
    ],
    filas: visibles.flatMap((grupo) =>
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
      }),
    ),
    // Misma codificación que en pantalla y en el Excel: la columna de
    // consolidación va resaltada para que se lea de un vistazo.
    celda: (_fila, columna) => {
      if (columna !== 7) return undefined;
      return { fondo: "#F6E6DC", texto: "#8A6114", negrita: true };
    },
    nota: `Unidades consolidadas: ${unidadesGeneral}`,
    pie: `Generado por ${sesion.user.name || sesion.user.usuario} · ${proveedoresVistos.size} proveedor(es)`,
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="consolidacion-compras-${fecha}.pdf"`,
    },
  });
}
