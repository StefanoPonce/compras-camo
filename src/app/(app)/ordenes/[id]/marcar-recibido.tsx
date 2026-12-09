"use client";
// Confirmación de recibo, producto por producto, hecha por el solicitante de
// la requisición cuando ya le llegó el material.
//
// Es una marca por renglón: de ella depende la etiqueta que se muestra en
// pantalla: mientras falte alguna, la requisición se ve "Pendiente a recibir";
// cuando la tienen todos sus renglones, "Recibido". Por eso el botón solo
// aparece al solicitante de ESA requisición; los demás solo ven si ya se
// confirmó.
//
// Cuando el solicitante confirma TODOS los productos, la requisición se cierra
// como "Recibida" y lo recibido se suma al inventario de cada material
// (existencia) y se marca cada renglón como inventariado.
//
// La marca es DEFINITIVA: al confirmarla el botón desaparece y solo queda la
// etiqueta con la fecha. No se ofrece forma de quitarla (ni en la interfaz ni
// en la acción del servidor), para que un "Recibido" no se pueda revertir.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmarReciboProducto } from "../../actions";
import { useDialogos } from "../../dialogos";

type Props = {
  /** Renglón (detalle_orden) del producto. */
  lineaId: number;
  /** Material, para el mensaje de confirmación. */
  material: string;
  /** ¿Ya lo confirmó el solicitante? */
  confirmado: boolean;
  /** Fecha de la confirmación ya formateada; null si no hay. */
  fecha: string | null;
  /** true solo para el solicitante de esta requisición, si ya está enviada y
   *  el producto ya está gestionado o comprado. No se pasa por haber marcado
   *  antes: una vez confirmado, la fila solo muestra la etiqueta y la fecha. */
  puedeMarcar: boolean;
};

export default function MarcarRecibido({ lineaId, material, confirmado, fecha, puedeMarcar }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const { confirmar, avisar } = useDialogos();

  async function marcar() {
    const ok = await confirmar({
      titulo: "Confirmar recepción",
      mensaje:
        `¿Confirmar que ya recibiste "${material}"?\n\n` +
        `Es el registro de que te llegó el material.\n` +
        `Cuando confirmes TODOS los productos de esta requisición, se cierra como "Recibida"\n` +
        `y lo recibido se suma al inventario automáticamente.\n\n` +
        `Esta confirmación es definitiva: una vez hecha no se puede deshacer.`,
      textoConfirmar: "Sí, lo recibí",
      peligro: true,
    });
    if (!ok) return;

    setOcupado(true);
    try {
      const resultado = await confirmarReciboProducto(lineaId, true);
      if (resultado?.error) {
        await avisar(resultado.error, "No se pudo guardar");
        return;
      }
      router.refresh();
    } catch {
      await avisar("No se pudo guardar la confirmación. Intenta de nuevo.", "Error");
    } finally {
      setOcupado(false);
    }
  }

  // Ya confirmado: la píldora y, DEBAJO, la fecha en que se confirmó. Sin
  // botón de deshacer. La fecha va debajo y no al lado para que la columna
  // "Recibido" no se ensanche con fechas largas.
  if (confirmado) {
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <span className="etiqueta et-recibido">Recibido</span>
        {fecha && <span className="text-xs text-tinta2 whitespace-nowrap">{fecha}</span>}
      </span>
    );
  }

  if (!puedeMarcar) return <span className="text-xs text-tinta2">—</span>;

  return (
    <button type="button" className="btn-secundario btn-chico" onClick={marcar} disabled={ocupado}>
      {ocupado ? "Guardando…" : "Marcar recibido"}
    </button>
  );
}
