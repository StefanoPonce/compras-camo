"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { resolverOrden, recibirOrden } from "../../actions";
import { useDialogos } from "../../dialogos";

/** Botones de revisión: autorizar (aprobar/rechazar) y recibir.
 *  Cada grupo se muestra según el permiso que traiga el rol en sesión.
 *
 *  Recibir ya no es un solo clic: el responsable de compras escribe el nombre de
 *  quien tomó el material y con eso se marca la requisición como recibida. */
export default function BotonesOrden({
  id,
  folio,
  estado,
  puedeAutorizar,
  puedeRecibir,
  porContar = [],
  pendientes = 0,
}: {
  id: number;
  folio: string;
  estado: string;
  puedeAutorizar: boolean;
  puedeRecibir: boolean;
  /** Nombres de los materiales que faltan por sumar al inventario: los que ya
   *  están Gestionados o ENTREGADOS y todavía no se han contado. Si la lista
   *  está vacía no hay nada que registrar. */
  porContar?: string[];
  /** Renglones que siguen "Pendiente de Compra": esos NO entran a inventario
   *  y dejan la requisición abierta para poder recibir el resto después. */
  pendientes?: number;
}) {
  const [comentario, setComentario] = useState("");
  const [recibio, setRecibio] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const dialogos = useDialogos();

  // Qué se va a sumar al inventario, en una línea legible (con muchas
  // materias la lista completa no cabe en el mensaje).
  const listaPorContar =
    porContar.length > 6 ? `${porContar.slice(0, 6).join(", ")} +${porContar.length - 6} más` : porContar.join(", ");

  async function resolver(nuevo: "Aprobada" | "Rechazada") {
    const { confirmar, avisar } = dialogos;
    if (nuevo === "Rechazada" && !comentario.trim()) {
      await avisar("Escribe el motivo del rechazo antes de continuar.", "Falta el motivo");
      return;
    }
    // Aprobar o rechaza deja rastro en la requisición y notifica al
    // solicitante, así que se pide confirmación antes de hacerlo.
    const ok = await confirmar({
      titulo: nuevo === "Rechazada" ? "Rechazar requisición" : "Aprobar requisición",
      mensaje:
        nuevo === "Rechazada"
          ? `¿Seguro que quieres rechazar la requisición ${folio}?\n\nQuedará en estado Rechazada y el solicitante verá el motivo que escribiste.`
          : `¿Seguro que quieres aprobar la requisición ${folio}?\n\nQuedará en estado Aprobada y desde ahí se podrá marcar como recibida.`,
      textoConfirmar: nuevo === "Rechazada" ? "Rechazar" : "Aprobar",
      peligro: nuevo === "Rechazada",
    });
    if (!ok) return;
    setOcupado(true);
    try {
      const resultado = await resolverOrden(id, nuevo, comentario.trim());
      // El servidor explica por qué no pudo autorizar (requisición de otra
      // área, jefe sin área asignada, ya revisada…): ese motivo es el que se
      // le muestra, en vez de un error genérico.
      if (resultado?.error) {
        await avisar(resultado.error, "No se pudo actualizar");
        return;
      }
      router.refresh();
    } catch {
      await avisar("No se pudo actualizar la requisición. Intenta de nuevo.", "Error");
    } finally {
      setOcupado(false);
    }
  }

  async function recibir() {
    const { confirmar, avisar } = dialogos;
    const nombre = recibio.trim();
    if (!nombre) {
      await avisar("Escribe el nombre de quien recibió la entrega.", "Falta el nombre");
      return;
    }
    const ok = await confirmar({
      titulo: "Registrar entrega",
      mensaje:
        `¿Registrar la entrega de la requisición ${folio}?\n\nRecibió: ${nombre}\n\n` +
        `Se sumarán al inventario ${porContar.length} producto(s): ${listaPorContar}.\n\n` +
        (pendientes > 0
          ? `Quedarán ${pendientes} material(es) pendiente de compra SIN sumar a la existencia y la requisición seguirá abierta.`
          : `La requisición quedará como Recibida.`),
      textoConfirmar: "Registrar entrega",
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await recibirOrden(id, nombre);
      router.refresh();
    } catch {
      await avisar("No se pudo registrar la entrega. Intenta de nuevo.", "Error");
    } finally {
      setOcupado(false);
    }
  }

  if (estado === "Pendiente" && puedeAutorizar) {
    return (
      <div className="tarjeta p-4 mt-4">
        <label className="block text-sm text-tinta2 mb-1.5 font-medium">Comentario (obligatorio para rechazar)</label>
        <textarea className="campo-input mb-3" rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
        <div className="flex gap-2 justify-end">
          <button disabled={ocupado} className="btn-peligro" onClick={() => resolver("Rechazada")}>Rechazar</button>
          <button disabled={ocupado} className="btn" onClick={() => resolver("Aprobada")}>Aprobar</button>
        </div>
      </div>
    );
  }
  // El panel aparece solo cuando hay algo que contar: material ya resuelto
  // (Gestionado o ENTREGADO) que todavía no ha entrado a la existencia.
  if ((estado === "Aprobada" || estado === "Recibida") && puedeRecibir && porContar.length > 0) {
    return (
      <div className="tarjeta p-4 mt-4">
        <label htmlFor="recibio" className="block text-sm text-tinta2 mb-1.5 font-medium">
          Registrar entrega
        </label>
        <p className="text-xs text-tinta2 mb-2">
          {pendientes > 0
            ? `Todavía faltan ${pendientes} material(es) por comprar: esos NO entran al inventario ahora. Se suman solo los que ya están Gestionados, y puedes volver a registrar cuando llegue el resto.`
            : "Se sumarán al inventario los materiales de esta requisición que falten por contar. Este nombre quedará impreso en la requisición."}
        </p>
        <p className="text-xs bg-superficie2 border border-borde rounded-md px-2.5 py-1.5 mb-3">
          <strong className="font-medium">Se sumarán {porContar.length} material(es):</strong> {listaPorContar}
        </p>
        <input
          id="recibio"
          className="campo-input mb-3"
          placeholder="Nombre de quien recibió la entrega"
          value={recibio}
          onChange={(e) => setRecibio(e.target.value)}
        />
        <div className="flex justify-end">
          <button disabled={ocupado || !recibio.trim()} className="btn" onClick={recibir}>
            {ocupado ? "Guardando…" : "Registrar entrega"}
          </button>
        </div>
      </div>
    );
  }
  return null;
}
