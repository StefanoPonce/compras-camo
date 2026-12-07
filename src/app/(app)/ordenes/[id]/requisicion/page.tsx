import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeVerModulo } from "@/lib/permisos";
import { textoPrograma } from "@/lib/programas";
import { textoDependencia } from "@/lib/dependencias";
import { veLaRequisicion } from "@/lib/alcance-area";
import { etiquetaUnidad } from "@/lib/unidades";
import {
  esRequisicionAprobada,
  estadoDeRenglonParaHoja,
  reciboDeRequisicion,
  requisicionTrabajada,
} from "@/lib/estado-gestion";
import type { RenglonHoja } from "@/lib/columnas-requisicion";
import HojaRequisicion, { type DatosHoja } from "./hoja-requisicion";

function fecha(d: Date) {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "long", year: "numeric" });
}

export default async function Requisicion({ params }: { params: { id: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) redirect("/login");
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "ordenes")) redirect("/");

  const o = await prisma.ordenCompra.findUniqueOrThrow({
    where: { id: Number(params.id) },
    include: {
      proveedor: true,
      solicitante: true,
      revisor: true,
      items: { include: { material: { include: { proveedor: true } }, proveedor: true }, orderBy: { id: "asc" } },
    },
  });

  // Un borrador todavía no es una requisición: no hay nada que imprimir de él.
  if (o.estado === "Borrador") redirect(`/ordenes/${o.id}/editar`);

  // La hoja es parte de la requisición: solo la abre su solicitante o quien
  // tenga visibilidad de esa área (administración, gestión o el jefe de la
  // gerencia de la que viene la requisición).
  if (!veLaRequisicion(sesion.user, o)) {
    redirect("/ordenes");
  }

  // La hoja lleva tres firmas y la del medio cambia según cómo terminó la
  // requisición: "Aprobado por" o "Rechazado por".
  const esRechazada = o.estado === "Rechazada";

  // Estado de compra de CADA renglón, para la columna "Estado" de la tabla:
  // renglón por renglón, qué material ya se gestionó y cuál ya se compró.
  // `trabajada` es de la requisición entera (ver requisicionTrabajada) y
  // `aprobada` decide si hay ciclo o si la píldora dice "Sin aprobar".
  const aprobada = esRequisicionAprobada(o.estado);
  const trabajada = requisicionTrabajada(o.items);

  // Todo ya traducido a texto: la hoja es un componente del navegador y aquí
  // solo se le pasa lo que hay que pintar (ver hoja-requisicion.tsx).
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

  // El recuadro "Recibido por": se pinta solo cuando hay a quién firmarlo
  // (misma regla que usaba la hoja antes de ser un componente).
  const { nombre: nombreRecibio, fecha: fechaEntrega } = reciboDeRequisicion(
    {
      recibidoPorTxt: o.recibidoPorTxt,
      fechaRecepcion: o.fechaRecepcion,
      solicitante: o.solicitante,
    },
    o.items.map((it) => ({
      estadoGestion: it.estadoGestion,
      recibidoSolicitante: it.recibidoSolicitante,
      recibidoSolicitanteEn: it.recibidoSolicitanteEn ? new Date(it.recibidoSolicitanteEn) : null,
    })),
  );

  const datos: DatosHoja = {
    id: o.id,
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
      mostrar: nombreRecibio !== null || fechaEntrega !== null,
      nombre: nombreRecibio || "—",
      fecha: fechaEntrega ? fecha(fechaEntrega) : "—",
    },
    items,
  };

  return <HojaRequisicion datos={datos} />;
}
