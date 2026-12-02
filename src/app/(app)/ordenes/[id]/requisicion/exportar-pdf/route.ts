import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { veLaRequisicion } from "@/lib/alcance-area";
import { puedeVerModulo } from "@/lib/permisos";
import { textoDependencia } from "@/lib/dependencias";
import { textoPrograma } from "@/lib/programas";
import { etiquetaUnidad } from "@/lib/unidades";
import { reciboDeRequisicion } from "@/lib/estado-gestion";
import { crearRequisicionPdf, type DatosRequisicionPdf } from "@/lib/pdf-requisicion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Misma fecha que imprime la página de la requisición. */
function fecha(d: Date) {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "long", year: "numeric" });
}

/**
 * Descarga la requisición como PDF, sin pasar por el diálogo de impresión del
 * navegador: el archivo se arma en el servidor con el mismo aspecto de la hoja
 * en pantalla (logo, folio, tabla, observaciones y firmas) y llega como
 * descarga normal.
 *
 * Mismas reglas de autorización que la página: módulo "ordenes" y visibilidad
 * de esa requisición según veLaRequisicion.
 */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return new Response("No autorizado", { status: 401 });
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "ordenes")) {
    return new Response("No autorizado", { status: 403 });
  }

  const o = await prisma.ordenCompra.findUnique({
    where: { id: Number(params.id) },
    include: {
      proveedor: true,
      solicitante: true,
      revisor: true,
      items: { include: { material: { include: { proveedor: true } }, proveedor: true }, orderBy: { id: "asc" } },
    },
  });
  if (!o) return new Response("No encontrada", { status: 404 });

  // Un borrador todavía no es una requisición: no hay nada que exportar.
  if (o.estado === "Borrador") {
    return Response.redirect(new URL(`/ordenes/${o.id}/editar`, request.url), 302);
  }

  // Misma regla que la página: solo su solicitante o quien tenga visibilidad
  // de esa área (administración, gestión o el jefe de la gerencia correspondiente).
  if (!veLaRequisicion(sesion.user, o)) {
    return new Response("No autorizado", { status: 403 });
  }

  const esRechazada = o.estado === "Rechazada";

  // Construimos el recuadro "Recibido por" con la misma regla que la página.
  const renglones = o.items.map((it) => ({
    estadoGestion: it.estadoGestion,
    recibidoSolicitante: it.recibidoSolicitante,
    recibidoSolicitanteEn: it.recibidoSolicitanteEn ? new Date(it.recibidoSolicitanteEn) : null,
  }));
  const { nombre: nombreRecibio, fecha: fechaEntrega } = reciboDeRequisicion(
    {
      recibidoPorTxt: o.recibidoPorTxt,
      fechaRecepcion: o.fechaRecepcion,
      solicitante: o.solicitante,
    },
    renglones,
  );

  const datos: DatosRequisicionPdf = {
    folio: o.folio,
    fecha: fecha(o.fecha),
    area: o.area || "",
    dependencia: textoDependencia(o.dependencia) || "—",
    justificacion: o.justificacion || "",
    esRechazada,
    solicitadoPor: {
      nombre: o.solicitante.nombre,
      fecha: fecha(o.fecha),
    },
    aprobadoPor: {
      nombre: o.revisor?.nombre || "—",
      fecha: o.fechaRevision ? fecha(o.fechaRevision) : "—",
    },
    recibidoPor: {
      nombre: nombreRecibio || "—",
      fecha: fechaEntrega ? fecha(fechaEntrega) : "—",
    },
    items: o.items.map((it) => ({
      descripcion: it.material.nombre,
      categoria: it.material.categoria,
      codigo: it.material.codigo,
      unidad: etiquetaUnidad(it.unidad || it.material.unidad),
      cantidad: String(it.cantidad),
      programa: it.programa ? textoPrograma(it.programa) : "—",
      proveedor: it.proveedor?.nombre || o.proveedor?.nombre || "—",
    })),
  };

  const pdf = await crearRequisicionPdf(datos);

  // El folio va en el nombre del archivo; lo que no sea de nombre de archivo
  // seguro se reemplaza para que ningún carácter rompa la cabecera.
  const folioLimpio = o.folio.replace(/[^A-Za-z0-9._-]+/g, "-");

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="requisicion-${folioLimpio}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
