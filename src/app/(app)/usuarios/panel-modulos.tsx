"use client";

import { MODULOS, type Modulo, type Rol } from "@/lib/permisos";

type Props = {
  rol: Rol;
  seleccionados: Modulo[];
  onToggle: (modulo: Modulo) => void;
  /** "usuario" (por omisión): módulos que verá una cuenta.
   *  "rol": módulos plantilla que traerá un rol nuevo. */
  modo?: "usuario" | "rol";
};

export default function PanelModulos({ rol, seleccionados, onToggle, modo = "usuario" }: Props) {
  const esRol = modo === "rol";
  const esAdministrador = !esRol && rol === "administrador";

  return (
    <fieldset className="sm:col-span-2 border border-borde rounded-lg p-3.5 bg-superficie2">
      <legend className="px-1 font-medium text-sm">
        {esRol ? "Módulos que traerá este rol" : "Módulos que podrá ver"}
      </legend>
      <p className="text-xs text-tinta2 mt-1 mb-3">
        {esRol ? (
          <>
            Marca libremente cuáles de los 10 módulos traerá este rol, incluidos Panel y
            Usuarios y roles. Cada módulo marcado concede todas sus acciones.
          </>
        ) : (
          <>
            Marca libremente cuáles de los 10 módulos verá este usuario. Si
            marcas un módulo que su rol normalmente no tiene, el usuario también recibe las acciones de
            ese módulo.
          </>
        )}
      </p>
      {esAdministrador && (
        <div className="rounded-lg bg-azulclaro text-azul px-3 py-2 text-xs mb-3">
          El administrador siempre conserva el acceso a todos los módulos para poder administrar los demás usuarios.
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-2">
        {MODULOS.map((modulo) => {
          // Todos los módulos se eligen libremente, también en un usuario.
          // El administrador conserva el acceso total para no quedarse fuera.
          const bloqueado = esAdministrador;
          const marcado = esAdministrador || seleccionados.includes(modulo.valor);
          return (
            <label
              key={modulo.valor}
              className="flex items-start gap-2.5 rounded-lg border border-borde bg-superficie px-3 py-2.5 cursor-pointer"
            >
              <input
                type="checkbox"
                name={bloqueado ? undefined : "modulos"}
                value={modulo.valor}
                checked={marcado}
                disabled={bloqueado}
                onChange={() => onToggle(modulo.valor)}
                className="mt-0.5 accent-verde"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{modulo.etiqueta}</span>
                <span className="block text-xs text-tinta2 mt-0.5">{modulo.descripcion}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
