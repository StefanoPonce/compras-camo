"use client";
import { useEffect, useRef, type FormEvent } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { descargarInventario } from "../actions";
import { useDialogos } from "../dialogos";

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
  const { confirmar } = useDialogos();
  // Marca de que el usuario ya aceptó el descargo y el envío se está
  // repitiendo a propósito (ver confirmarDescargo).
  const yaConfirmado = useRef(false);

  // Tras un descargo exitoso se vacían cantidad y motivo (y el material
  // vuelve al de arriba de la lista): si no, quedaría escrito lo mismo y un
  // segundo clic en "Descargar" repetiría el movimiento sin querer.
  useEffect(() => {
    if (!estado.exito) return;
    formulario.current?.reset();
  }, [estado]);

  const elegido = materiales.find((m) => m.id === inicial) || materiales[0];
  const disponibles = materiales.filter((m) => m.existencia > 0);

  // Antes de restar la existencia pedimos confirmación con los datos exactos
  // del descargo, para evitar salidas de bodega por un clic accidental.
  //
  // La confirmación ya no es una ventana del navegador (que frenaba el envío
  // sola): hay que cortarlo en el momento y volver a mandarlo cuando el
  // usuario acepte. requestSubmit vuelve a disparar el envío con el MISMO
  // botón, así que el servidor recibe el formulario igual que en un clic
  // normal y el botón de "Descargando…" sigue funcionando.
  async function confirmarDescargo(e: FormEvent<HTMLFormElement>) {
    // Segunda pasada: el usuario ya aceptó, se deja enviar sin volver a preguntar.
    if (yaConfirmado.current) {
      yaConfirmado.current = false;
      return;
    }

    const form = e.currentTarget;
    const datos = new FormData(form);
    const material = materiales.find((m) => m.id === Number(datos.get("materialId")));
    const cantidad = Number(datos.get("cantidad"));
    if (!material || !Number.isInteger(cantidad) || cantidad <= 0) return;

    // El submitter se toma ANTES de esperar: la respuesta llega después de
    // que el evento ya terminó.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    e.preventDefault();

    const ok = await confirmar({
      titulo: "Confirmar descargo",
      mensaje:
        `Material: ${material.nombre} (${material.codigo})\n` +
        `Cantidad: ${cantidad} ${material.unidad}\n` +
        `Existencia: ${material.existencia} → ${material.existencia - cantidad} ${material.unidad}\n\n` +
        `Esta acción resta la existencia de inmediato y queda registrada en la bitácora.`,
      textoConfirmar: "Descargar",
      peligro: true,
    });
    if (!ok) return;

    yaConfirmado.current = true;
    try {
      if (submitter) form.requestSubmit(submitter);
      else form.requestSubmit();
    } catch {
      // Si el formulario ya no está en la página (o el navegador no admite
      // requestSubmit) se libera la marca, para no saltarse la próxima
      // confirmación.
      yaConfirmado.current = false;
    }
  }

  if (!materiales.length) {
    return (
      <div className="tarjeta p-6 mb-5 text-tinta2 text-sm">
        {textoVacio || "No hay materiales en el catálogo todavía."}
      </div>
    );
  }

  return (
    <details className="tarjeta p-4 mb-5" open={Boolean(inicial)}>
      <summary className="btn cursor-pointer select-none no-imprimir">+ Nuevo descargo (salida de bodega)</summary>
      <form ref={formulario} action={accion} onSubmit={confirmarDescargo} className="grid sm:grid-cols-2 gap-3 mt-4">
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
