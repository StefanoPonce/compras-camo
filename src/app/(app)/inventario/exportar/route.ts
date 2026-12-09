import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { crearExcelBonito, respuestaExcel, ColumnaExcel } from "@/lib/exportar-excel";
import { puede, puedeVerModulo } from "@/lib/permisos";
import { fechaHoraHN } from "@/lib/fechas";
import { textoDependencia, SIN_AREA_ASIGNADA } from "@/lib/dependencias";
import { nombreRol } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Descarga como Excel el historial de descargos de inventario, con el mismo
 *  filtro de gerencia y las mismas columnas que se ven en pantalla. */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "inventario")) {
    return new Response("No autorizado", { status: 403 });
  }
  if (!puede(sesion.user.rol, "inventario.descargar", sesion.user.modulosPermitidos)) {
    return new Response("No autorizado", { status: 403 });
  }

  const url = new URL(request.url);
  const filtroGerencia = url.searchParams.get("gerencia");

  const esAdmin = sesion.user.rol === "administrador";
  const uid = Number(sesion.user.id);

  const descargos = await prisma.descargoInventario.findMany({
    where: esAdmin
      ? filtroGerencia
        ? filtroGerencia === SIN_AREA_ASIGNADA
          ? { usuario: { area: null } }
          : { usuario: { area: filtroGerencia } }
        : {}
      : { usuarioId: uid },
    include: {
      material: true,
      ...(esAdmin
        ? { usuario: { select: { nombre: true, usuario: true, area: true, rol: true } } }
        : {}),
    },
    orderBy: { fecha: "desc" },
    take: esAdmin ? 200 : 100,
  });

  const columnas: ColumnaExcel[] = [
    { header: "Fecha y hora", width: 20, horizontal: "left" } as const,
    ...(esAdmin ? [{ header: "Usuario", width: 30, horizontal: "left" } as const] : []),
    ...(esAdmin ? [{ header: "Gerencia", width: 30, horizontal: "left" } as const] : []),
    { header: "Material", width: 30, horizontal: "left" } as const,
    { header: "Código", width: 12, horizontal: "left" } as const,
    { header: "Cantidad", width: 12, horizontal: "right", numFmt: "#,##0" } as const,
    { header: "Existencia", width: 20, horizontal: "left" } as const,
    { header: "Motivo", width: 30, horizontal: "left" } as const,
  ];

  const filas = descargos.map((d) => {
    const u = (d as { usuario?: { nombre?: string; rol?: string; area?: string | null } }).usuario;
    const nombreUsuario = esAdmin && u
      ? `${u.nombre ?? ""} (${nombreRol((u.rol ?? "") as any)})`
      : "";
    const gerencia = esAdmin && u
      ? u.area ? textoDependencia(u.area) : "—"
      : "";
    return [
      fechaHoraHN(d.fecha),
      ...(esAdmin ? [nombreUsuario] : []),
      ...(esAdmin ? [gerencia] : []),
      d.material.nombre,
      d.material.codigo,
      d.cantidad,
      `${d.existenciaAntes} → ${d.existenciaDespues}`,
      d.motivo,
    ];
  });

  const descripcion = `Fundación CAMO · Descargos registrados`;
  const archivo = await crearExcelBonito({
    titulo: "Historial de descargos de inventario",
    descripcion,
    nombreHoja: "Descargos",
    columnas,
    filas,
    textoTotal: `Total de descargos: ${descargos.length}`,
  });

  return respuestaExcel(archivo, `descargos-inventario-${new Date().toISOString().slice(0, 10)}`);
}
