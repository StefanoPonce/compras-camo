"use client";
import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { descargarInventario } from "../actions";

type Material = { id: number; codigo: string; nombre: string; unidad: string; existencia: number };

function BotonDescargar() {
  const { pending } = useFormStatus();
  return (
    <button className="btn" disabled={pending}>
      {pending ? "Descargando…" : "Descargar del inventario"}
    </button>
  );
}

/** Forma de salida de bodega: elige material, cantidad y motivo.
 *  `inicial` permite abrirlo con un material ya elegido (desde /materiales). */
export default function FormularioDescargo({
  materiales,
  inicial,
  textoVacio,
}: {
  materiales: Material[];
  inicial?: number;
  /** Mensaje cuando la lista viene vacía (cambia según quién consulta). */
  textoVacio?: string;
}) {
  const [estado, accion] = useFormState(descargarInventario, { error: null });
  const formulario = useRef<HTMLFormElement>(null);

  // Tras un descargo exitoso se vacían cantidad y motivo (y el material
  // vuelve al de arriba de la lista): si no, quedaría escrito lo mismo y un
  // segundo clic en "Descargar" repetiría el movimiento sin querer.
  useEffect(() => {
    if (!estado.exito) return;
    formulario.current?.reset();
  }, [estado]);

  const elegido = materiales.find((m) => m.id === inicial) || materiales[0];
  const disponibles = materiales.filter((m) => m.existencia > 0);

  if (!materiales.length) {
    return (
      <div className="tarjeta p-6 mb-5 text-tinta2 text-sm">
        {textoVacio || "No hay materiales en el catálogo todavía."}
      </div>
    );
  }

  return (
    <details className="tarjeta p-4 mb-5" open={Boolean(inicial)}>
      <summary className="btn cursor-pointer select-none">+ Nuevo descargo (salida de bodega)</summary>
      <form ref={formulario} action={accion} className="grid sm:grid-cols-2 gap-3 mt-4">
        {estado.exito && (
          <div className="sm:col-span-2 bg-verdeclaro text-verde text-sm px-3 py-2 rounded-lg border border-verde/20">
            ✓ {estado.exito}
          </div>
        )}
        {estado.error && (
          <div className="sm:col-span-2 bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>
        )}

        <label className="sm:col-span-2 block">
          <span className="block text-xs text-tinta2 mb-1">Material a descargar</span>
          <select className="campo-input" name="materialId" defaultValue={elegido?.id}>
            {materiales.map((m) => (
              <option key={m.id} value={m.id}>
                {m.codigo} — {m.nombre} (existencia: {m.existencia} {m.unidad})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-xs text-tinta2 mb-1">Cantidad a restar</span>
          <input className="campo-input" name="cantidad" type="number" min={1} step={1} placeholder="Ej. 5" required />
        </label>

        <label className="block">
          <span className="block text-xs text-tinta2 mb-1">Motivo o destino</span>
          <input className="campo-input" name="motivo" placeholder="Ej. Consumo de enfermería" required />
        </label>

        <p className="sm:col-span-2 text-xs text-tinta2">
          {disponibles.length === materiales.length
            ? "El descargo resta la existencia al instante y queda registrado con tu nombre en la bitácora."
            : "Hay materiales sin existencia; no podrán descargarse."}
        </p>

        <div className="sm:col-span-2">
          <BotonDescargar />
        </div>
      </form>
    </details>
  );
}
