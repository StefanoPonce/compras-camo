"use client";
import { useTransition } from "react";
import { eliminarRol } from "../../actions";
import { useDialogos } from "../../dialogos";

export default function BotonEliminarRol({
  clave,
  nombre,
  asignados,
}: {
  clave: string;
  nombre: string;
  asignados: number;
}) {
  const [pendiente, iniciar] = useTransition();
  const { confirmar, avisar } = useDialogos();

  async function eliminar() {
    // Con usuarios asignados no hay nada que confirmar: solo se explica por
    // qué no se puede borrar todavía.
    if (asignados > 0) {
      await avisar(
        `El rol "${nombre}" todavía tiene ${asignados} usuario(s) asignado(s).\n\nPrimero cámbiales el rol desde la pestaña Usuarios.`,
        "Rol en uso",
      );
      return;
    }

    const ok = await confirmar({
      titulo: "Eliminar rol",
      mensaje: `¿Eliminar el rol "${nombre}"?\n\nEsta acción no se puede deshacer.`,
      textoConfirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;

    iniciar(async () => {
      const datos = new FormData();
      datos.set("clave", clave);
      const resultado = await eliminarRol({ error: null }, datos);
      if (resultado?.error) await avisar(resultado.error, "No se pudo eliminar");
      else if (resultado?.exito) await avisar(resultado.exito, "Rol eliminado");
    });
  }

  return (
    <button className="btn-peligro btn-chico" disabled={pendiente} onClick={eliminar}>
      {pendiente ? "…" : "Eliminar"}
    </button>
  );
}
