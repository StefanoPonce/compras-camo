import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  filtrarPorCategoria,
  obtenerConsolidacion,
  soloPendientes,
  unidadesDe,
} from "@/lib/consolidacion";
import { crearExcelBonito, respuestaExcel } from "@/lib/exportar-excel";
import { puede, puedeVerModulo } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Descarga el listado del módulo Compras con los mismos filtros que la
 *  pantalla (categoría) y la misma regla de visibilidad (soloPendientes): lo
 *  que ya se gestionó o compró no aparece, igual que en la vista. */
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
    }),
  );
  const unidadesGeneral = visibles.reduce((suma, grupo) => suma + grupo.unidades, 0);
  const descripcion = `Fundación CAMO · Requisiciones aprobadas${
    categoria ? ` · Categoría: ${categoria}` : ""
  }`;

  const archivo = await crearExcelBonito({
    titulo: "Materiales por comprar",
    descripcion,
    nombreHoja: "Compras",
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
    textoTotal: `Unidades por comprar: ${unidadesGeneral}`,
    resaltar: (_fila, columna) => {
      if (columna === 7) {
        return { fondo: "FFF6EEDC", texto: "FF8A6114", negrita: true };
      }
      return undefined;
    },
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return respuestaExcel(archivo, `compras-${fecha}.xlsx`);
}
