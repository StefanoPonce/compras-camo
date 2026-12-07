"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { eliminarBorrador } from "../../actions";
import { useDialogos } from "../../dialogos";

/** Botón de "Borrar borrador". Solo aparece en los borradores, que son
 *  requisiciones a medio llenar: se pueden descartar sin dejar rastro, porque
 *  nunca entraron a revisión. Pide confirmación porque el formulario ya se
 *  vació al enviarlo. */
export default function BorrarBorrador({ id, folio }: { id: number; folio: string }) {
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const { confirmar, avisar } = useDialogos();

  async function borrar() {
    const ok = await confirmar({
      titulo: "Borrar borrador",
      mensaje:
        `¿Borrar el borrador ${folio}?\n\n` +
        `Se pierde todo lo que llevabas escrito en él. Si solo querías dejar de verlo más por ahora, ciérralo sin borrar.`,
      textoConfirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;

    setOcupado(true);
    try {
      await eliminarBorrador(id);
      router.push("/ordenes");
      router.refresh();
    } catch {
      await avisar("No se pudo borrar el borrador. Intenta de nuevo.", "Error");
      setOcupado(false);
    }
  }

  return (
    <button onClick={borrar} disabled={ocupado} className="btn-peligro btn-chico">
      {ocupado ? "Borrando…" : "Borrar borrador"}
    </button>
  );
}
