"use client";

/** Casilla "Campo Proveedor en requisiciones" (Usuarios → editar/crear).
 *
 *  No es un módulo: decide si este usuario ve la columna "Proveedor" de cada
 *  renglón al crear o editar una requisición. El servidor lo guarda como el
 *  token SIN_CAMPO_PROVEEDOR dentro de `Usuario.modulosPermitidos`
 *  (ver src/lib/permisos.ts), así que no hace falta migrar la base.
 *
 *  Truco del envío: siempre va un input oculto con "0" y, si la casilla está
 *  marcada, también el checkbox con "1". Así el servidor distingue
 *  "no vino el campo" (se asume que ve el campo, como siempre) de
 *  "vino en 0" (el administrador lo ocultó). */
type Props = {
  /** ¿Ve el usuario el campo Proveedor? */
  ver: boolean;
  onCambio: (valor: boolean) => void;
  /** El administrador siempre ve el campo: la casilla sale marcada y
   *  apagada, igual que en el panel de módulos. */
  bloqueado?: boolean;
};

export default function PanelCampoProveedor({ ver, onCambio, bloqueado = false }: Props) {
  const marcado = bloqueado || ver;

  return (
    <fieldset className="sm:col-span-2 border border-borde rounded-lg p-3.5 bg-superficie2">
      <legend className="px-1 font-medium text-sm">Campo Proveedor en requisiciones</legend>
      <p className="text-xs text-tinta2 mt-1 mb-3">
        Si está marcado, al crear o editar una requisición se muestra la columna
        <strong> Proveedor</strong> de cada renglón. Desmárcalo para ocultarle ese campo a
        esta persona: la requisición se guarda igual, solo que sin proveedor. No tiene nada
        que ver con el módulo Proveedores.
      </p>
      {bloqueado && (
        <div className="rounded-lg bg-azulclaro text-azul px-3 py-2 text-xs mb-3">
          El administrador siempre ve el campo Proveedor en sus requisiciones.
        </div>
      )}
      <label className="flex items-start gap-2.5 rounded-lg border border-borde bg-superficie px-3 py-2.5 cursor-pointer max-w-xl">
        <input
          type="checkbox"
          // Sin name cuando está bloqueado: no se manda nada y el servidor
          // asume "ve el campo", que es el comportamiento de siempre.
          name={bloqueado ? undefined : "verCampoProveedor"}
          value="1"
          checked={marcado}
          disabled={bloqueado}
          onChange={(evento) => onCambio(evento.target.checked)}
          className="mt-0.5 accent-verde"
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium">Ver el campo Proveedor al hacer una requisición</span>
          <span className="block text-xs text-tinta2 mt-0.5">
            Desmárcalo para que esta persona no vea ni pueda escribir el proveedor de cada material.
          </span>
        </span>
      </label>
      {/* Siempre presente para que el servidor sepa que el campo sí vino:
          "0" solo = oculto; "0" y "1" = visible. */}
      {!bloqueado && <input type="hidden" name="verCampoProveedor" value="0" />}
    </fieldset>
  );
}
