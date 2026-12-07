import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  filtrarPorCategoria,
  obtenerConsolidacion,
  soloPendientes,
  unidadesDe,
} from "@/lib/consolidacion";
import { crearListadoPdf } from "@/lib/exportar-pdf";
import { puede, puedeVerModulo } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Descarga como PDF el listado que se está viendo en el módulo Compras, con
 *  el mismo filtro de categoría y las mismas columnas que el Excel. */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "compras")) {
    return new Response("No autorizado", { status: 403 });
  }
  if (!puede(sesion.user.rol, "compras.ver", sesion.user.modulosPermitidos)) {
    return new Response("No autorizado", { status: 403 });
  }

  const url = new URL(request.url);
  const categoria = (url.searchParams.get("categoria") || "").trim();

  const { grupos } = await obtenerConsolidacion({ filtro: "aprobadas" });
  const visibles = filtrarPorCategoria(soloPendientes(grupos), categoria);

  const unidadesGeneral = visibles.reduce((suma, grupo) => suma + grupo.unidades, 0);

  // Proveedores distintos que aparecen en todo el listado.
  const proveedoresVistos = new Set<number>();
  for (const grupo of visibles) {
    for (const item of grupo.items) {
      for (const p of item.proveedores) proveedoresVistos.add(p.id);
    }
  }

  const bytes = await crearListadoPdf({
    titulo: "Materiales por comprar",
    subtitulo: `Fundación CAMO · Requisiciones aprobadas${
      categoria ? ` · Categoría: ${categoria}` : ""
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
    celda: (_fila, columna) => {
      if (columna !== 7) return undefined;
      return { fondo: "#F6E6DC", texto: "#8A6114", negrita: true };
    },
    nota: `Unidades por comprar: ${unidadesGeneral}`,
    pie: `Generado por ${sesion.user.name || sesion.user.usuario} · ${proveedoresVistos.size} proveedor(es)`,
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="compras-${fecha}.pdf"`,
    },
  });
}
