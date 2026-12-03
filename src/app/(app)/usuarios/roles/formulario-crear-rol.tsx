"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { crearRol } from "../../actions";
import { type Modulo } from "@/lib/permisos";
import PanelModulos from "../panel-modulos";

function BotonGuardar() {
  const { pending } = useFormStatus();
  return (
    <button className="btn sm:col-span-2 justify-self-start" disabled={pending}>
      {pending ? "Guardando…" : "Guardar rol"}
    </button>
  );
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

export default function FormularioCrearRol() {
  const [estado, accion] = useFormState(crearRol, { error: null });
  const [seleccionados, setSeleccionados] = useState<Modulo[]>(["panel"]);
  const formulario = useRef<HTMLFormElement>(null);

  // Tras crear el rol, dejo el formulario listo para otro.
  useEffect(() => {
    if (!estado.exito) return;
    formulario.current?.reset();
    setSeleccionados(["panel"]);
  }, [estado]);

  function alternarModulo(modulo: Modulo) {
    if (modulo === "panel") return;
    setSeleccionados((actuales) =>
      actuales.includes(modulo) ? actuales.filter((valor) => valor !== modulo) : [...actuales, modulo]
    );
  }

  return (
    <details className="tarjeta p-4 mb-5">
      <summary className="btn cursor-pointer select-none">+ Nuevo rol</summary>
      <form ref={formulario} action={accion} className="grid sm:grid-cols-2 gap-3 mt-4">
        {estado.exito && (
          <div className="sm:col-span-2 bg-verdeclaro text-verde text-sm px-3 py-2 rounded-lg border border-verde/20">
            ✓ {estado.exito}
          </div>
        )}
        {estado.error && (
          <div className="sm:col-span-2 bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>
        )}
        <Campo
          name="nombre"
          etiqueta="Nombre del rol *"
          ayuda="Es el nombre que se verá en el menú y en el desplegable al crear usuarios."
        >
          <input id="nombre" className="campo-input" name="nombre" placeholder="Nombre del rol" required />
        </Campo>
        <div className="hidden sm:block" />
        <PanelModulos
          rol=""
          modo="rol"
          seleccionados={seleccionados}
          onToggle={alternarModulo}
        />
        <BotonGuardar />
      </form>
    </details>
  );
}
