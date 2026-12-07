"use client";
import { useTransition } from "react";
import { eliminarMaterial } from "../actions";
import { useDialogos } from "../dialogos";

export default function BotonEliminarMaterial({ id, nombre }: { id: number; nombre: string }) {
  const [pendiente, iniciar] = useTransition();
  const { confirmar, avisar } = useDialogos();

  async function eliminar() {
    const ok = await confirmar({
      titulo: "Eliminar material",
      mensaje: `¿Eliminar "${nombre}" del catálogo?`,
      textoConfirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;

    iniciar(async () => {
      const datos = new FormData();
      datos.set("id", String(id));
      const resultado = await eliminarMaterial({ error: null }, datos);
      if (resultado?.error) await avisar(resultado.error, "No se pudo eliminar");
    });
  }

  return (
    <button className="btn-peligro btn-chico" disabled={pendiente} onClick={eliminar}>
      {pendiente ? "…" : "Eliminar"}
    </button>
  );
}
