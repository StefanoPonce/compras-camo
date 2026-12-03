"use client";
import { useTransition } from "react";
import { eliminarRol } from "../../actions";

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

  function eliminar() {
    const aviso =
      asignados > 0
        ? `El rol "${nombre}" todavía tiene ${asignados} usuario(s) asignado(s). Primero cámbiales el rol desde la pestaña Usuarios.`
        : `¿Eliminar el rol "${nombre}"? Esta acción no se puede deshacer.`;
    if (asignados > 0) {
      alert(aviso);
      return;
    }
    if (!confirm(aviso)) return;

    iniciar(async () => {
      const datos = new FormData();
      datos.set("clave", clave);
      const resultado = await eliminarRol({ error: null }, datos);
      if (resultado?.error) alert(resultado.error);
      else if (resultado?.exito) alert(resultado.exito);
    });
  }

  return (
    <button className="btn-peligro btn-chico" disabled={pendiente} onClick={eliminar}>
      {pendiente ? "…" : "Eliminar"}
    </button>
  );
}
