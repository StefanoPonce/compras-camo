import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { veLaRequisicion } from "@/lib/alcance-area";
import { puedeVerModulo } from "@/lib/permisos";
import { textoDependencia } from "@/lib/dependencias";
import { textoPrograma } from "@/lib/programas";
import { etiquetaUnidad } from "@/lib/unidades";
import {
  esRequisicionAprobada,
  estadoDeRenglonParaHoja,
  reciboDeRequisicion,
  requisicionTrabajada,
} from "@/lib/estado-gestion";
import { columnasDeUrl, type RenglonHoja } from "@/lib/columnas-requisicion";
import { crearExcelBonito, respuestaExcel } from "@/lib/exportar-excel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Misma fecha que imprime la página de la requisición. */
function fecha(d: Date) {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "long", year: "numeric" });
}

/**
 * Descarga la requisición como Excel (.xlsx), sin pasar por el diálogo de
 * impresión del navegador: el archivo se arma en el servidor con las columnas
 * que el usuario eligió en la hoja (?columnas=).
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

  const url = new URL(request.url);

  // Columnas que pidió el usuario (?columnas=, que manda la página desde su
  // panel). Un enlace viejo sin parámetro saca el formato completo.
  const columnas = columnasDeUrl(url.searchParams.get("columnas"));

  // Estado de compra de cada renglón: la misma columna "Estado" que imprime
  // la pantalla, con la misma regla (ver estadoDeRenglonParaHoja).
  const aprobada = esRequisicionAprobada(o.estado);
  const trabajada = requisicionTrabajada(o.items);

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

  // Un renglón con TODAS las columnas ya traducidas: de ahí el Excel se queda
  // con las elegidas y en el orden en que vinieron.
  const items: RenglonHoja[] = o.items.map((it, i) => ({
    no: String(i + 1),
    descripcion: it.material.nombre,
    categoria: it.material.categoria,
    codigo: it.material.codigo,
    unidad: etiquetaUnidad(it.unidad || it.material.unidad),
    cantidad: String(it.cantidad),
    programa: it.programa ? textoPrograma(it.programa) : "—",
    proveedor: it.proveedor?.nombre || "—",
    estado: estadoDeRenglonParaHoja(it, { trabajada, aprobada }),
  }));

  // Columnas de Excel, en el orden que el usuario eligió.
  const columnasExcel = columnas.map((c) => {
    const anchoPorDefecto: Record<string, number> = {
      no: 8,
      descripcion: 40,
      categoria: 22,
      codigo: 14,
      unidad: 12,
      cantidad: 12,
      programa: 30,
      proveedor: 26,
      estado: 34,
    };
    return {
      header: c.etiqueta,
      width: anchoPorDefecto[c.id] ?? 20,
      horizontal: (c.alineacion === "der" ? "right" : c.alineacion === "centro" ? "center" : "left") as
        | "left"
        | "center"
        | "right"
        | undefined,
    };
  });

  const filas = items.map((r) => columnas.map((c) => r[c.id]));

  const folioLimpio = o.folio.replace(/[^A-Za-z0-9._-]+/g, "-");

  const libro = await crearExcelBonito({
    titulo: "Requisición de Productos y Materiales",
    descripcion: `Fundación CAMO - Honduras · Folio: ${o.folio} · Área: ${o.area || "—"} · Dependencia: ${textoDependencia(o.dependencia) || "—"}`,
    nombreHoja: "Requisición",
    columnas: columnasExcel,
    filas,
    textoTotal: `Total de artículos: ${items.length} · Solicitado por: ${o.solicitante.nombre} · ${fecha(o.fecha)}`,
  });

  return respuestaExcel(libro, `requisicion-${folioLimpio}.xlsx`);
}
