"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { resolverOrden } from "../../actions";
import { useDialogos } from "../../dialogos";

/** Botones de revisión: autorizar (aprobar/rechazar).
 *  Cada grupo se muestra según el permiso que traiga el rol en sesión. */
export default function BotonesOrden({
  id,
  folio,
  estado,
  puedeAutorizar,
}: {
  id: number;
  folio: string;
  estado: string;
  puedeAutorizar: boolean;
}) {
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const dialogos = useDialogos();

  async function resolver(nuevo: "Aprobada" | "Rechazada") {
    const { confirmar, avisar } = dialogos;
    if (nuevo === "Rechazada" && !comentario.trim()) {
      await avisar("Escribe el motivo del rechazo antes de continuar.", "Falta el motivo");
      return;
    }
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
  return null;
}
