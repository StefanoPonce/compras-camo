import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeVerModulo } from "@/lib/permisos";
import { textoPrograma } from "@/lib/programas";
import { textoDependencia } from "@/lib/dependencias";
import { veLaRequisicion } from "@/lib/alcance-area";
import { etiquetaUnidad } from "@/lib/unidades";
import { reciboDeRequisicion } from "@/lib/estado-gestion";
import ImagenLogo from "./imagen-logo";
import BotonExportarPdf from "../../../boton-exportar-pdf";
import BotonPdf from "../../../boton-pdf";
import Link from "next/link";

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

  return (
    <div className="max-w-3xl mx-auto">
      {/* Los botones de esta fila no se imprimen: en papel solo va la hoja.
          "Exportar a PDF" baja el archivo armado en el servidor (igual que
          en Materiales) e "Imprimir" abre el diálogo del navegador.
          "Regresar" devuelve a la requisición de la que se vino. */}
      <div className="flex items-center justify-between gap-2 flex-wrap mb-4 no-imprimir">
        <Link href={`/ordenes/${o.id}`} className="btn-secundario">
          Regresar
        </Link>
        <div className="flex gap-2 flex-wrap">
          <BotonExportarPdf href={`/ordenes/${o.id}/requisicion/exportar-pdf`} />
          <BotonPdf texto="Imprimir" />
        </div>
      </div>

      {/* A partir de aquí, todo está pensado para verse igual en pantalla
          y al imprimir — imita la hoja física de requisición. */}
      <div className="tarjeta p-8">
        <div className="text-center mb-6">
          <ImagenLogo />
          <h1 className="font-sora text-xl font-semibold">Fundación CAMO - Honduras</h1>
          <p className="text-sm font-medium mt-3">Requisición de Productos y Materiales</p>
          {/* El área que el usuario escribió, visible bajo el nombre de la fundación. */}
          <p className="text-sm mt-2">Área de: <span className="font-medium">{o.area || "—"}</span></p>
        </div>

        <table className="w-full text-sm mb-5">
          <tbody>
            <tr>
              <td className="py-1 pr-2 font-medium whitespace-nowrap">Dependencia:</td>
              <td className="py-1 border-b border-tinta">{textoDependencia(o.dependencia) || "—"}</td>
              <td className="py-1 pl-4 pr-2 font-medium whitespace-nowrap">Fecha:</td>
              <td className="py-1 border-b border-tinta">{fecha(o.fecha)}</td>
            </tr>
            <tr>
              <td className="py-1 pr-2 font-medium whitespace-nowrap">Folio:</td>
              <td className="py-1 border-b border-tinta font-mono">{o.folio}</td>
            </tr>
          </tbody>
        </table>

        <p className="text-sm mb-2">Lista de productos, materiales, suministros, equipo médico, útiles de oficina u otros solicitados:</p>

        <table className="w-full text-sm border border-tinta mb-4" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th className="border border-tinta px-2 py-1 w-10">No.</th>
              <th className="border border-tinta px-2 py-1 text-left">Descripción del Artículo</th>
              <th className="border border-tinta px-2 py-1 text-left w-28">Categoría</th>
              <th className="border border-tinta px-2 py-1 w-24">Código</th>
              <th className="border border-tinta px-2 py-1 w-24">Unidad</th>
              <th className="border border-tinta px-2 py-1 w-20">Cantidad</th>
              <th className="border border-tinta px-2 py-1 text-left">Programa</th>
              <th className="border border-tinta px-2 py-1 text-left">Proveedor</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((it, i) => (
              <tr key={it.id}>
                <td className="border border-tinta px-2 py-1 text-center">{i + 1}</td>
                <td className="border border-tinta px-2 py-1">{it.material.nombre}</td>
                <td className="border border-tinta px-2 py-1">{it.material.categoria}</td>
                <td className="border border-tinta px-2 py-1 text-center font-mono">{it.material.codigo}</td>
                <td className="border border-tinta px-2 py-1 text-center">{etiquetaUnidad(it.unidad || it.material.unidad)}</td>
                <td className="border border-tinta px-2 py-1 text-center">{it.cantidad}</td>
                <td className="border border-tinta px-2 py-1">{it.programa ? textoPrograma(it.programa) : "—"}</td>
                <td className="border border-tinta px-2 py-1">{it.proveedor?.nombre || o.proveedor?.nombre || "—"}</td>
              </tr>
            ))}
            {/* filas vacías para completar la hoja, como en el formato físico */}
            {Array.from({ length: Math.max(0, 4 - o.items.length) }).map((_, i) => (
              <tr key={"vacia" + i}>
                <td className="border border-tinta px-2 py-3">&nbsp;</td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
                <td className="border border-tinta px-2 py-3"></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border border-tinta p-2.5 mb-8 min-h-[52px]">
          <p className="text-xs font-medium mb-1">Observaciones:</p>
          <p className="text-sm">{o.justificacion}</p>
        </div>

        <div className="grid grid-cols-2 border border-tinta text-sm">
          <div className="border-r border-b border-tinta p-2.5">
            <p>Solicitado por:</p>
            <p className="mt-3">Nombre: <span className="font-medium">{o.solicitante.nombre}</span></p>
            <p className="mt-3">Fecha de solicitud: <span className="font-medium">{fecha(o.fecha)}</span></p>
          </div>
          <div className="border-b border-tinta p-2.5">
            {/* El revisor es el mismo usuario que aprobó o rechazó, así que
                el recuadro cambia de nombre según cómo terminó la requisición. */}
            <p>{esRechazada ? "Rechazado por:" : "Aprobado por:"}</p>
            <p className="mt-3">Nombre: <span className="font-medium">{o.revisor?.nombre || "—"}</span></p>
            <p className="mt-3">
              {esRechazada ? "Fecha de rechazo: " : "Fecha de aprobación: "}
              <span className="font-medium">{o.fechaRevision ? fecha(o.fechaRevision) : "—"}</span>
            </p>
          </div>
 {/* El recuadro "Recibido por" usa la nueva regla: si el sub administrador ya
          escribió quién tomó el material, se muestra eso. Si no, y el solicitante
          confirmó que recibió TODO, se muestra el nombre del solicitante y la fecha
          del último material que confirmó. De lo contrario se oculta. */}
          {(() => {
           const renglones = o.items.map((it) => ({
  recibidoSolicitante: it.recibidoSolicitante,
  recibidoSolicitanteEn: it.recibidoSolicitanteEn
    ? new Date(it.recibidoSolicitanteEn)
    : null,
  estadoGestion: it.estadoGestion,
            }));
            const { nombre, fecha: fechaEntrega } = reciboDeRequisicion(
              {
                recibidoPorTxt: o.recibidoPorTxt,
                fechaRecepcion: o.fechaRecepcion,
                solicitante: o.solicitante,
              },
              renglones,
            );
            return (
              <div className="col-span-2 p-2.5 text-center">
                {nombre !== null || fechaEntrega !== null ? (
                  <>
                    <p>Recibido por:</p>
                    <p className="mt-3">Nombre: <span className="font-medium">{nombre || "—"}</span></p>
                    <p className="mt-3">Fecha de entrega: <span className="font-medium">{fechaEntrega ? fecha(fechaEntrega) : "—"}</span></p>
                  </>
                ) : null}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
