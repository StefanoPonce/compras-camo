"use client";
import { useTransition } from "react";
import { eliminarUsuario } from "../actions";
import { useDialogos } from "../dialogos";

export default function BotonEliminarUsuario({ id, nombre }: { id: number; nombre: string }) {
  const [pendiente, iniciar] = useTransition();
  const { confirmar, avisar } = useDialogos();

  async function eliminar() {
    const ok = await confirmar({
      titulo: "Eliminar cuenta",
      mensaje: `¿Eliminar la cuenta de "${nombre}"?\n\nEsta acción no se puede deshacer.`,
      textoConfirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;

    iniciar(async () => {
      const datos = new FormData();
      datos.set("id", String(id));
      const resultado = await eliminarUsuario({ error: null }, datos);
      if (resultado?.error) await avisar(resultado.error, "No se pudo eliminar");
      else if (resultado?.exito) await avisar(resultado.exito, "Cuenta eliminada");
    });
  }

  return (
    <button className="btn-peligro btn-chico" disabled={pendiente} onClick={eliminar}>
      {pendiente ? "…" : "Eliminar"}
    </button>
  );
}
