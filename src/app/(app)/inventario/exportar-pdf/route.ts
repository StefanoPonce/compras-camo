import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { crearListadoPdf } from "@/lib/exportar-pdf";
import { puede, puedeVerModulo } from "@/lib/permisos";
import { fechaHoraHN } from "@/lib/fechas";
import { textoDependencia, SIN_AREA_ASIGNADA } from "@/lib/dependencias";
import { nombreRol } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Descarga como PDF el historial de descargos de inventario, con el mismo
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

  const columnas: { titulo: string; peso: number; alinear?: "izq" | "der" | "centro" }[] = [
    { titulo: "Fecha y hora", peso: 90 },
    ...(esAdmin ? [{ titulo: "Usuario", peso: 130 }] : []),
    ...(esAdmin ? [{ titulo: "Gerencia", peso: 130 }] : []),
    { titulo: "Material", peso: 130 },
    { titulo: "Código", peso: 50 },
    { titulo: "Cantidad", peso: 70, alinear: "der" },
    { titulo: "Existencia", peso: 90 },
    { titulo: "Motivo", peso: 130 },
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
      String(d.cantidad),
      `${d.existenciaAntes} → ${d.existenciaDespues}`,
      d.motivo,
    ];
  });

  const bytes = await crearListadoPdf({
    titulo: "Historial de descargos de inventario",
    subtitulo: `Generado el ${fechaHoraHN(new Date())}`,
    columnas,
    filas,
    nota: `Total de descargos: ${descargos.length}`,
    pie: `Generado por ${sesion.user.name || sesion.user.usuario}`,
  });

  const fecha = new Date().toISOString().slice(0, 10);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="descargos-inventario-${fecha}.pdf"`,
    },
  });
}
