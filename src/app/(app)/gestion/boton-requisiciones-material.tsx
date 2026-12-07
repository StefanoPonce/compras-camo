"use client";
// Botón de cada renglón de la consolidación de Gestión: abre una ventana con
// la lista de requisiciones donde se está solicitando ese material (folio,
// fecha, solicitante, cantidad pedida y estado), sin salir de la página.
//
// La lista es exactamente la que indica la columna "Origen" de la fila: las
// requisiciones de ese grupo de proveedor que traen el material, de modo que
// lo que se ve en la ventana coincide con lo que se imprime en el consolidado.
//
// Además de mirar, la ventana sirve para DECIDIR A QUIÉN se le gestionó (o se
// le compró). Es el ÚNICO lugar donde se registra: la tabla ya no lleva
// columna de conteo, porque un campo por fila repartía las unidades solo —del
// renglón más viejo al más reciente— y no dejaba elegir. Acá cada solicitante
// lleva SU propio campo, que escribe únicamente el renglón de SU requisición.
// El encargado pone 1 en Erick y 0 en Luis, y el de Luis se queda sin
// resolver: no se le pudo gestionar.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { actualizarConteoRenglon } from "../actions";
import { useDialogos } from "../dialogos";
import { CLASE_ESTADO, type EstadoVisible } from "@/lib/estado-gestion";

export type RequisicionDelMaterial = {
  id: number;
  folio: string;
  /** Fecha ya formateada en el servidor (es-HN). */
  fecha: string;
  /** Estado calculado de la requisición entera (ver estadoVisibleDe). */
  estado: EstadoVisible;
  solicitante: string;
  /** Lo que pide esta requisición de este material (no la suma consolidada). */
  cantidad: number;
  unidad: string;
  /** Renglón (detalle_orden) de ESTA requisición para este material: es el
   *  único que toca el campo de esta fila de la ventana. */
  lineaId: number;
  /** Unidades que ese renglón ya trae en cada contador. De ahí sale lo que
   *  muestra el campo y hasta cuánto acepta. */
  gestionadas: number;
  compradas: number;
  /** Motivo por el que el renglón no admite cambios (null si lo admite):
   *  requisición aún no aprobada o material ya en inventario. */
  bloqueo: string | null;
};

type Props = {
  material: { nombre: string; codigo: string };
  requisiciones: RequisicionDelMaterial[];
  /** Qué contador escribe este módulo: el de gestión o el de compras. */
  campo: "gestionada" | "comprada";
  /** Nombre del contador ("Cantidad gestionada" o "Cantidad comprada"): es el
   *  encabezado del campo de cada solicitante en la ventana y el texto de los
   *  mensajes, que es donde queda dicho hasta cuánto se puede poner. */
  titulo: string;
};

function numero(n: number) {
  return n.toLocaleString("es-HN");
}

export default function BotonRequisicionesMaterial({ material, requisiciones, campo, titulo }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [ocupando, setOcupando] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const { avisar } = useDialogos();

  useEffect(() => {
    if (!abierto) return;

    const elementoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflowAnterior = document.body.style.overflow;
    const alPresionarTecla = (evento: KeyboardEvent) => {
      // Solo cierra: los valores tecleados se guardan únicamente con el
      // botón "Aplicar", así que cerrar con Esc no aplica nada.
      if (evento.key === "Escape") setAbierto(false);
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", alPresionarTecla);
    const enfocar = window.requestAnimationFrame(() => botonCerrar.current?.focus());

    return () => {
      window.cancelAnimationFrame(enfocar);
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", alPresionarTecla);
      elementoAnterior?.focus();
    };
  }, [abierto]);

  // Lo que el contador de este módulo ya registra en el renglón de ese
  // solicitante, y lo máximo que puede llevar: la cantidad pedida menos lo que
  // ya resolvió EL OTRO contador (lo gestionado no se puede comprar y viceversa).
  const registradasDe = (req: RequisicionDelMaterial) =>
    campo === "comprada" ? req.compradas : req.gestionadas;
  const topeDe = (req: RequisicionDelMaterial) =>
    campo === "comprada" ? req.cantidad - req.gestionadas : req.cantidad - req.compradas;

  // Estado para rastrear los valores actuales de todos los inputs
  // para que el botón "Aplicar" pueda guardar todos los cambios de una vez.
  const [valores, setValores] = useState<Record<number, string>>(() => {
    const inicial: Record<number, string> = {};
    requisiciones.forEach((req) => {
      inicial[req.lineaId] = String(registradasDe(req));
    });
    return inicial;
  });

  const actualizarValor = (lineaId: number, valor: string) => {
    setValores((prev) => ({ ...prev, [lineaId]: valor }));
  };

  /** Aviso cuando el material ya no tiene unidades pendientes. Es el momento en
   *  el que su fila deja de aparecer en la lista de este módulo (soloPendientes,
   *  en src/lib/consolidacion.ts), así que se dice antes de refrescar, que es
   *  cuando se va de la pantalla. */
  async function avisoMaterialResuelto() {
    await avisar(
      `✓ Material completo\n\n` +
        `«${material.nombre}» (${material.codigo}) ya no tiene unidades pendientes: ` +
        `todas están gestionadas o compradas.\n\n` +
        `Por eso deja de aparecer en esta vista.`,
      "Material completo",
    );
  }

  /** Guarda TODOS los cambios de una vez al presionar el botón "Aplicar".
   *  Recorre cada requisición y guarda los valores que hayan cambiado.
   *
   *  Es el ÚNICO camino para guardar: ni al salir del campo ni al cerrar la
   *  ventana se manda nada, así un clic en un espacio en blanco no aplica un
   *  número que el usuario todavía no revisó. */
  async function aplicarTodos() {
    setGuardando(true);
    const cambios: Array<{ req: RequisicionDelMaterial; valor: number }> = [];

    // Recopilar todos los cambios pendientes
    for (const req of requisiciones) {
      const textoActual = valores[req.lineaId];
      // Campo vacío = no se escribió nada: no se aplica, para que borrar el
      // contenido a mano no se interprete como un 0.
      if (textoActual === undefined || textoActual.trim() === "") continue;
      const valor = Math.round(Number(textoActual));
      const registradas = registradasDe(req);

      if (req.bloqueo || !Number.isFinite(valor) || valor === registradas) continue;

      // Validar que no exceda el tope
      const tope = topeDe(req);
      if (valor > tope) {
        await avisar(
          `El valor para ${req.solicitante} (${req.folio}) excede el máximo permitido.\n\n` +
            `Puedes ingresar hasta ${Math.max(tope, 0)} unidades.`,
          "Valor demasiado alto",
        );
        setGuardando(false);
        return;
      }

      cambios.push({ req, valor });
    }

    // Guardar todos los cambios secuencialmente
    let errores = 0;
    // Si el último cambio dejó el material sin unidades pendientes, su fila se
    // va de la vista: se guarda para avisarlo al terminar.
    let resuelto = false;
    for (const { req, valor } of cambios) {
      setOcupando(req.lineaId);
      try {
        const resultado = await actualizarConteoRenglon(campo, req.lineaId, valor);
        if (resultado?.error) {
          await avisar(resultado.error, "No se pudo guardar");
          errores++;
          continue;
        }
        if (typeof resultado?.materialResuelto === "boolean") resuelto = resultado.materialResuelto;
        if (typeof resultado?.aplicadas === "number" && resultado.aplicadas < valor) {
          await avisar(
            `Solo se pudieron registrar ${resultado.aplicadas} de ${valor} unidad(es) para ${req.solicitante} (${req.folio}).\n\n` +
              `Ya no queda espacio en ese renglón.`,
            "Solo se registró una parte",
          );
        }
      } catch {
        await avisar(`No se pudo actualizar "${titulo}" para ${req.solicitante}.`, "Error");
        errores++;
      } finally {
        setOcupando(null);
      }
    }

    setGuardando(false);

    // El aviso va ANTES del refresh: al refrescar la fila completada desaparece
    // y la ventana se cierra sola.
    if (cambios.length === 0) {
      await avisar("No hay cambios pendientes por aplicar.", "Sin cambios");
    } else if (errores === 0) {
      if (resuelto) await avisoMaterialResuelto();
      else await avisar(`✓ Se aplicaron ${cambios.length} cambio(s) correctamente.`, "Cambios aplicados");
    }
    router.refresh();
  }

  // Un renglón siempre nace de una requisición, pero por si acaso no se ofrece
  // un botón que abriría una ventana vacía.
  if (!requisiciones.length) return null;

  const tituloVentana = `Requisiciones que solicitan ${material.nombre}`;

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto(true)}
        className="btn-secundario btn-chico"
        aria-label={`${tituloVentana} (${requisiciones.length})`}
      >
        Ver requisiciones ({requisiciones.length})
      </button>

      {abierto && (
        <div
          className="no-imprimir fixed inset-0 z-[1000] flex items-center justify-center bg-tinta/90 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(evento) => {
            // Clic en el fondo: solo cierra. Los valores tecleados no se
            // aplican (eso lo decide el botón "Aplicar").
            if (evento.target === evento.currentTarget) setAbierto(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tituloVentana}
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-superficie shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-borde px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{material.nombre}</p>
                <p className="font-mono text-xs text-tinta2 mt-0.5">{material.codigo}</p>
                <p className="text-xs text-tinta2 mt-1">
                  {requisiciones.length} requisición(es) donde se solicita este material
                </p>
              </div>
              <button
                ref={botonCerrar}
                type="button"
                onClick={() => setAbierto(false)}
                className="btn-secundario btn-chico shrink-0"
                aria-label="Cerrar lista de requisiciones"
              >
                Cerrar
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
              <p className="mb-3 text-xs text-tinta2">
                Indica en <strong className="text-tinta">{titulo}</strong> cuántas unidades de este material se le
                {campo === "comprada" ? " compraron" : " gestionaron"} a cada solicitante.{" "}
                {campo === "comprada" ? (
                  <>Lo que dejes en 0 sigue pendiente de compra.</>
                ) : (
                  <>
                    Lo que dejes en <strong className="text-tinta">0</strong> es lo que{" "}
                    <strong className="text-tinta">no se pudo gestionar</strong>: queda pendiente y{" "}
                    <strong className="text-tinta">pasa al módulo Compras</strong>.
                  </>
                )}
              </p>
              <table className="w-full tabla" style={{ minWidth: 700 }}>
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Fecha</th>
                    <th>Solicitante</th>
                    <th className="text-right">Cantidad</th>
                    <th className="text-center">{titulo}</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {requisiciones.map((req) => {
                    const registradas = registradasDe(req);
                    const tope = topeDe(req);
                    const ocupado = ocupando === req.lineaId;
                    return (
                      <tr key={req.id}>
                        <td className="font-mono">
                          <Link
                            href={`/ordenes/${req.id}`}
                            className="text-verde"
                            onClick={() => setAbierto(false)}
                          >
                            {req.folio}
                          </Link>
                        </td>
                        <td>{req.fecha}</td>
                        <td>{req.solicitante}</td>
                        <td className="text-right whitespace-nowrap">
                          <strong>{numero(req.cantidad)}</strong>{" "}
                          <span className="text-tinta2">{req.unidad}</span>
                        </td>
                        <td>
                          <div className="flex flex-col items-center gap-0.5">
                            <input
                              type="number"
                              value={valores[req.lineaId] ?? String(registradas)}
                              onChange={(evento) => actualizarValor(req.lineaId, evento.target.value)}
                              min={0}
                              max={Math.max(tope, 0)}
                              step={1}
                              disabled={Boolean(req.bloqueo) || ocupado || guardando}
                              aria-label={`${titulo} para ${req.solicitante} (${req.folio})`}
                              title={
                                req.bloqueo ??
                                `${titulo} de ${req.solicitante} — máximo ${Math.max(tope, 0)} de ${req.cantidad}`
                              }
                              className="w-20 px-2 py-1 text-xs text-center border border-borde rounded-lg bg-superficie text-tinta disabled:opacity-60"
                            />
                            {/* El otro contador no se puede ver desde aquí si
                                no se le pone su propio campo, así que al menos
                                queda dicho por qué no entra todo lo pedido. */}
                            {req.bloqueo ? (
                              <span className="text-[10px] text-tinta2 text-center leading-tight">{req.bloqueo}</span>
                            ) : campo === "comprada" && req.gestionadas > 0 ? (
                              <span className="text-[10px] text-tinta2">{req.gestionadas} ya gestionada(s)</span>
                            ) : campo === "gestionada" && req.compradas > 0 ? (
                              <span className="text-[10px] text-tinta2">{req.compradas} ya comprada(s)</span>
                            ) : campo === "gestionada" &&
                              Number(valores[req.lineaId] ?? registradas) === 0 ? (
                              // 0 = no se pudo gestionar: ahí queda dicho en la
                              // propia fila a dónde va esa unidad (el mismo
                              // morado de la píldora "En proceso de compra").
                              <span className="text-[10px] text-morado text-center leading-tight">
                                No gestionado · va a Compras
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <span className={"etiqueta " + CLASE_ESTADO[req.estado]}>{req.estado}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="border-t border-borde px-4 py-3 flex items-center justify-between gap-3">
              <p className="text-xs text-tinta2">
                Los cambios solo se guardan al pulsar <strong className="text-tinta">Aplicar</strong>. Clic
                fuera de la ventana o Esc para cerrar sin aplicar.
              </p>
              <button
                type="button"
                onClick={aplicarTodos}
                disabled={guardando || Boolean(ocupando)}
                className="btn text-sm"
              >
                {guardando ? "Aplicando…" : "Aplicar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
