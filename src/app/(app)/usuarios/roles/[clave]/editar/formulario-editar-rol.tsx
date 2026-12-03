"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { editarRol } from "../../../../actions";
import { MODULOS, type Modulo } from "@/lib/permisos";
import PanelModulos from "../../../panel-modulos";

type Rol = {
  clave: string;
  nombre: string;
  modulos: string[];
  esSistema: boolean;
};

function BotonGuardar() {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>;
}

function Campo({
  name,
  etiqueta,
  ayuda,
  children,
}: {
  name: string;
  etiqueta: string;
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="block text-xs text-tinta2 mb-1 font-medium">{etiqueta}</label>
      {children}
      {ayuda && <p className="text-xs text-tinta2 mt-1">{ayuda}</p>}
    </div>
  );
}

/** Módulos guardados del rol, sin el reservado de Usuarios y con el panel fijo. */
function modulosIniciales(modulos: string[]): Modulo[] {
  const validos = MODULOS.map((m) => m.valor).filter(
    (m) => m === "panel" || (m !== "usuarios" && modulos.includes(m)),
  );
  return validos.includes("panel") ? validos : ["panel", ...validos];
}

export default function FormularioEditarRol({ rol }: { rol: Rol }) {
  const accion = editarRol.bind(null, rol.clave);
  const [estado, ejecutar] = useFormState(accion, { error: null });
  const [seleccionados, setSeleccionados] = useState<Modulo[]>(() => modulosIniciales(rol.modulos));

  function alternarModulo(modulo: Modulo) {
    if (modulo === "panel") return;
    setSeleccionados((actuales) =>
      actuales.includes(modulo) ? actuales.filter((valor) => valor !== modulo) : [...actuales, modulo]
    );
  }

  return (
    <form action={ejecutar} className="tarjeta p-5 grid gap-3.5">
      {estado.error && <div className="bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>}
      <div className="grid sm:grid-cols-2 gap-3.5">
        <Campo
          name="nombre"
          etiqueta="Nombre del rol *"
          ayuda="Cambiar el nombre no cambia la clave interna ni los permisos."
        >
          <input id="nombre" className="campo-input" name="nombre" defaultValue={rol.nombre} required />
        </Campo>
        <div className="text-xs text-tinta2 self-end pb-2">
          Clave interna: <span className="font-mono">{rol.clave}</span>
          {rol.esSistema ? " · rol del sistema" : ""}
        </div>
      </div>
      <PanelModulos rol="" modo="rol" seleccionados={seleccionados} onToggle={alternarModulo} />
      <p className="text-xs text-tinta2">
        Los módulos son la plantilla para los usuarios nuevos. Los usuarios que ya tienen este rol
        conservan los módulos que tengan asignados; se cambian desde la pestaña Usuarios.
      </p>
      <div className="flex gap-2 justify-end">
        <a href="/usuarios/roles" className="btn-secundario">Cancelar</a>
        <BotonGuardar />
      </div>
    </form>
  );
}
