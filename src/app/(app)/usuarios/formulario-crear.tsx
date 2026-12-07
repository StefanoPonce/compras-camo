"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { crearUsuario } from "../actions";
import { MODULOS, type Modulo, type Rol } from "@/lib/permisos";
import { DEPENDENCIAS } from "@/lib/dependencias";
import PanelModulos from "./panel-modulos";
import PanelCampoProveedor from "./panel-campo-proveedor";

type RolOpcion = { clave: string; nombre: string; modulos: string[] };

/** Módulos válidos de la plantilla del rol, tal como se marcaron. */
function modulosDe(rol: RolOpcion | undefined): Modulo[] {
  return MODULOS.map((m) => m.valor).filter((m) => !!rol?.modulos.includes(m));
}

function BotonGuardar() {
  const { pending } = useFormStatus();
  return <button className="btn sm:col-span-2 justify-self-start" disabled={pending}>{pending ? "Guardando…" : "Guardar usuario"}</button>;
}

/** Campo con su nombre arriba. El texto de ayuda (placeholder) desaparece
 *  apenas se empieza a escribir, así que el nombre del campo va escrito. */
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

export default function FormularioCrearUsuario({ roles }: { roles: RolOpcion[] }) {
  const [estado, accion] = useFormState(crearUsuario, { error: null });
  const inicial = roles.find((r) => r.clave === "responsable_solicitante") ?? roles[0];
  const [rol, setRol] = useState<Rol>(inicial?.clave ?? "");
  const [seleccionados, setSeleccionados] = useState<Modulo[]>(() => modulosDe(inicial));
  // Campo "Proveedor" visible en las requisiciones de esta cuenta: por
  // omisión sí, que es como ha sido siempre.
  const [verProveedor, setVerProveedor] = useState(true);
  const formulario = useRef<HTMLFormElement>(null);

  // Tras crear un usuario, vacío los campos. Si no, quedarían los mismos
  // datos y un segundo clic en "Guardar" daría error de cuenta duplicada.
  useEffect(() => {
    if (!estado.exito) return;
    formulario.current?.reset();
    setRol(inicial?.clave ?? "");
    setSeleccionados(modulosDe(inicial));
    setVerProveedor(true);
  }, [estado, inicial]);

  // El rol trae sus módulos por defecto; el administrador los ajusta después.
  function cambiarRol(valor: string) {
    setRol(valor);
    setSeleccionados(modulosDe(roles.find((r) => r.clave === valor)));
    // Al cambiar de rol se vuelve al valor por omisión: no arrastrar la
    // casilla de otro rol (el administrador, además, siempre lo ve).
    setVerProveedor(true);
  }

  function alternarModulo(modulo: Modulo) {
    setSeleccionados((actuales) =>
      actuales.includes(modulo) ? actuales.filter((valor) => valor !== modulo) : [...actuales, modulo]
    );
  }

  return (
    <details className="tarjeta p-4 mb-5">
      <summary className="btn cursor-pointer select-none">+ Nuevo usuario</summary>
      <form ref={formulario} action={accion} className="grid sm:grid-cols-2 gap-3 mt-4">
        {estado.exito && (
          <div className="sm:col-span-2 bg-verdeclaro text-verde text-sm px-3 py-2 rounded-lg border border-verde/20">
            ✓ {estado.exito}
          </div>
        )}
        {estado.error && (
          <div className="sm:col-span-2 bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>
        )}
        <Campo name="nombre" etiqueta="Nombre completo *">
          <input id="nombre" className="campo-input" name="nombre" placeholder="Nombre completo" required />
        </Campo>
        <Campo name="usuario" etiqueta="Cuenta de acceso *" ayuda="Es el nombre con el que entra al sistema.">
          <input
            id="usuario"
            className="campo-input"
            name="usuario"
            placeholder="Cuenta de acceso"
            autoCapitalize="none"
            autoComplete="off"
            required
          />
        </Campo>
        <Campo name="rol" etiqueta="Rol *" ayuda="Al elegir el rol se precargan sus módulos; puedes ajustarlos abajo.">
          <select
            id="rol"
            className="campo-input"
            name="rol"
            value={rol}
            onChange={(evento) => cambiarRol(evento.target.value)}
            required
          >
            {roles.map((r) => (
              <option key={r.clave} value={r.clave}>{r.nombre}</option>
            ))}
          </select>
        </Campo>
        <Campo name="area" etiqueta="Área (gerencia)" ayuda="Marca a qué gerencia pertenece: de ahí salen las requisiciones que verá y, si es jefe inmediato, las que podrá autorizar.">
          <select
            id="area"
            className="campo-input"
            name="area"
            defaultValue=""
            // Un jefe sin área no vería ni autorizaría nada de su gerencia,
            // así que el sistema exige elegirla (también lo revisa el servidor).
            required={rol === "jefe_inmediato"}
          >
            <option value="">Sin área asignada</option>
            {DEPENDENCIAS.map((d) => (
              <option key={d.valor} value={d.valor}>{d.etiqueta}</option>
            ))}
          </select>
        </Campo>
        <Campo name="clave" etiqueta="Contraseña *" ayuda="Mínimo 6 caracteres.">
          <input
            id="clave"
            className="campo-input"
            name="clave"
            placeholder="Contraseña (mínimo 6 caracteres)"
            required
          />
        </Campo>
        <PanelModulos rol={rol} seleccionados={seleccionados} onToggle={alternarModulo} />
        <PanelCampoProveedor
          ver={verProveedor}
          onCambio={setVerProveedor}
          bloqueado={rol === "administrador"}
        />
        <BotonGuardar />
      </form>
    </details>
  );
}
