"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { editarUsuario } from "../../../actions";
import { MODULOS, normalizarModulos, veCampoProveedor, type Modulo, type Rol } from "@/lib/permisos";
import { DEPENDENCIAS } from "@/lib/dependencias";
import PanelModulos from "../../panel-modulos";
import PanelCampoProveedor from "../../panel-campo-proveedor";

type Usuario = {
  id: number;
  nombre: string;
  usuario: string;
  rol: Rol;
  /** Gerencia de la cuenta (valor de src/lib/dependencias.ts). */
  area: string | null;
  modulosPermitidos: string[];
};

type RolOpcion = { clave: string; nombre: string; modulos: string[] };

/** Módulos válidos de la plantilla del rol, tal como se marcaron. */
function modulosDe(rol: RolOpcion | undefined): Modulo[] {
  return MODULOS.map((m) => m.valor).filter((m) => !!rol?.modulos.includes(m));
}

function BotonGuardar() {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>;
}

/** Campo con su nombre arriba. Al editar, los campos ya vienen llenos y el
 *  texto de ayuda (placeholder) no se ve, así que el nombre de cada campo
 *  tiene que estar escrito siempre. */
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

export default function FormularioEditarUsuario({ u, roles }: { u: Usuario; roles: RolOpcion[] }) {
  const accion = editarUsuario.bind(null, u.id);
  const [estado, ejecutar] = useFormState(accion, { error: null });
  const [rol, setRol] = useState<Rol>(u.rol);
  const [seleccionados, setSeleccionados] = useState<Modulo[]>(() => normalizarModulos(u.modulosPermitidos, u.rol));
  // ¿Ve el campo Proveedor en sus requisiciones? Se lee del valor guardado
  // (el token SIN_CAMPO_PROVEEDOR dentro de modulosPermitidos).
  const [verProveedor, setVerProveedor] = useState(() => veCampoProveedor(u.modulosPermitidos));

  // Al cambiar de rol se precargan los módulos plantilla de ese rol; el
  // administrador puede ajustarlos antes de guardar.
  function cambiarRol(valor: string) {
    setRol(valor);
    setSeleccionados(modulosDe(roles.find((r) => r.clave === valor)));
  }

  function alternarModulo(modulo: Modulo) {
    setSeleccionados((actuales) =>
      actuales.includes(modulo) ? actuales.filter((valor) => valor !== modulo) : [...actuales, modulo]
    );
  }

  return (
    <form action={ejecutar} className="tarjeta p-5 grid gap-3.5 w-full">
      {estado.error && <div className="bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>}
      <div className="grid sm:grid-cols-2 gap-3.5">
        <Campo name="nombre" etiqueta="Nombre completo *">
          <input id="nombre" className="campo-input" name="nombre" defaultValue={u.nombre} required />
        </Campo>
        {/* La cuenta de acceso se puede cambiar: el admin a veces la crea mal
            y, mientras el usuario no haya entrado, es más fácil corregirla
            que dar de baja la cuenta y crear otra. */}
        <Campo name="usuario" etiqueta="Cuenta de acceso *" ayuda="Es el nombre con el que entra al sistema.">
          <input
            id="usuario"
            className="campo-input"
            name="usuario"
            defaultValue={u.usuario}
            autoCapitalize="none"
            autoComplete="off"
            required
          />
        </Campo>
        <Campo name="rol" etiqueta="Rol *" ayuda="Al cambiar el rol se precargan sus módulos; puedes ajustarlos abajo.">
          <select
            id="rol"
            className="campo-input"
            name="rol"
            value={rol}
            onChange={(evento) => cambiarRol(evento.target.value)}
          >
            {roles.map((r) => (
              <option key={r.clave} value={r.clave}>{r.nombre}</option>
            ))}
          </select>
        </Campo>
        <Campo
          name="area"
          etiqueta="Área (gerencia)"
          ayuda="Es la gerencia de la persona: sus requisiciones nacen en esa área y, si es jefe inmediato, solo ve y autoriza las de ahí. Si se cambia de gerencia, se cambia aquí."
        >
          <select
            id="area"
            className="campo-input"
            name="area"
            defaultValue={u.area || ""}
            // Un jefe sin área no vería ni autorizaría nada de su gerencia:
            // el sistema exige elegirla (también lo revisa el servidor).
            required={rol === "jefe_inmediato"}
          >
            <option value="">Sin área asignada</option>
            {DEPENDENCIAS.map((d) => (
              <option key={d.valor} value={d.valor}>{d.etiqueta}</option>
            ))}
          </select>
        </Campo>
        <Campo name="clave" etiqueta="Nueva contraseña" ayuda="Déjala en blanco si no quieres cambiarla.">
          <input id="clave" className="campo-input" name="clave" placeholder="Nueva contraseña (opcional)" />
        </Campo>
      </div>
      <PanelModulos rol={rol} seleccionados={seleccionados} onToggle={alternarModulo} />
      <PanelCampoProveedor
        ver={verProveedor}
        onCambio={setVerProveedor}
        bloqueado={rol === "administrador"}
      />
      <div className="flex gap-2 justify-end">
        <a href="/usuarios" className="btn-secundario">Cancelar</a>
        <BotonGuardar />
      </div>
    </form>
  );
}
