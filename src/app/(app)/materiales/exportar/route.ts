import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { crearExcelBonito, respuestaExcel } from "@/lib/exportar-excel";
import { prisma } from "@/lib/prisma";
import { puedeVerModulo } from "@/lib/permisos";
import { describirFiltrosMateriales, normalizarFiltrosMateriales, ordenarMateriales, whereMateriales } from "@/lib/materiales-filtros";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "materiales")) {
    return new Response("No autorizado", { status: 403 });
  }

  // Mismos filtros que la pantalla: lo que se ve en /materiales es lo que se
  // descarga (búsqueda, categoría y existencia).
  const filtros = normalizarFiltrosMateriales(Object.fromEntries(new URL(request.url).searchParams));

  const materiales = ordenarMateriales(
    await prisma.material.findMany({
      where: whereMateriales(filtros),
      include: { proveedor: { select: { nombre: true } } },
      // Sin orderBy: el orden lo manda ordenarMateriales() (por nombre, en
      // español), para que el Excel salga igual que la pantalla.
    }),
  );

  const detalleFiltros = describirFiltrosMateriales(filtros);

  const archivo = await crearExcelBonito({
    titulo: "Listado de materiales",
    descripcion: [
      "Fundación CAMO · Catálogo de materiales e inventario",
      detalleFiltros,
    ]
      .filter(Boolean)
      .join(" · "),
    nombreHoja: "Materiales",
    columnas: [
      { header: "Código", width: 15 },
      { header: "Material", width: 34 },
      { header: "Categoría", width: 21 },
      { header: "Unidad", width: 15 },
      { header: "Proveedor", width: 31 },
      { header: "Existencia", width: 15, horizontal: "right", numFmt: "#,##0" },
      { header: "Mínimo", width: 13, horizontal: "right", numFmt: "#,##0" },
      { header: "Estado", width: 13, horizontal: "center" },
    ],
    filas: materiales.map((material) => [
      material.codigo,
      material.nombre,
      material.categoria,
      material.unidad,
      material.proveedor?.nombre ?? "",
      material.existencia,
      material.minimo,
      material.activo ? "Activo" : "Inactivo",
    ]),
    textoTotal: `Total de materiales: ${materiales.length}`,
    resaltar: (fila, columna) => {
      if (columna === 5 && typeof fila[5] === "number" && typeof fila[6] === "number" && fila[5] <= fila[6]) {
        return { fondo: "FFF6E6E4", texto: "FF8C2F2A", negrita: true };
      }
      if (columna === 7) {
        return fila[columna] === "Activo"
          ? { fondo: "FFE2EDE9", texto: "FF12564A", negrita: true }
          : { fondo: "FFF6E6E4", texto: "FF8C2F2A", negrita: true };
      }
      return undefined;
    },
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return respuestaExcel(archivo, `materiales-${fecha}.xlsx`);
}
