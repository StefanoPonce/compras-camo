"use client";

// Diálogos del sistema.
//
// Todas las confirmaciones y avisos que antes abría la ventana del navegador
// (window.confirm / window.alert) salen ahora como una ventana DENTRO del
// sistema, con los mismos colores, botones y tipografía del resto de la
// aplicación (ver tailwind.config.ts y las clases .btn / .btn-secundario /
// .btn-peligro de globals.css).
//
// Hay UNA sola ventana para toda la aplicación: se monta una vez en
// app/(app)/layout.tsx, así que cualquier pantalla puede pedir una sin tener
// que montar su propio modal. Se usa con el hook useDialogos():
//
//   const { confirmar, avisar } = useDialogos();
//
//   if (!(await confirmar({ titulo: "…", mensaje: "…" }))) return;
//   await avisar("Se guardó correctamente.");
//
// Las dos devuelven una promesa: `confirmar` resuelve true solo cuando el
// usuario acepta, y `avisar` se resuelve cuando cierra el aviso.
//
// Para las pantallas que envían un formulario (action + onSubmit) hay un
// detalle: la confirmación ya no es sincrónica, así que hay que cortar el
// envío en el momento (preventDefault) y volver a mandarlo cuando el usuario
// acepte, con requestSubmit(submitter). Ver ese patrón en
// ordenes/formulario-orden.tsx y en inventario/formulario-descargo.tsx.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** Lo que se le pide a la ventana de confirmación. */
export type PedidoConfirmacion = {
  /** Línea de título, en negrita. */
  titulo: string;
  /** Texto del cuerpo. Se respeta el salto de línea (\n). */
  mensaje: string;
  /** Texto del botón de aceptar (por omisión "Confirmar"). */
  textoConfirmar?: string;
  /** Texto del botón de cancelar (por omisión "Cancelar"). */
  textoCancelar?: string;
  /** true para acciones destructivas: el botón de aceptar sale en rojo
   *  (mismo estilo .btn-peligro que usan los botones de eliminar). */
  peligro?: boolean;
};

type Peticion =
  | ({ tipo: "confirmar" } & PedidoConfirmacion)
  | { tipo: "avisar"; titulo: string; mensaje: string };

type DialogosApi = {
  /** Ventana de confirmación: true solo si el usuario aceptó. */
  confirmar: (pedido: PedidoConfirmacion) => Promise<boolean>;
  /** Aviso de una sola tecla ("Aceptar"). El título es opcional. */
  avisar: (mensaje: string, titulo?: string) => Promise<void>;
};

const Contexto = createContext<DialogosApi | null>(null);

/** Hook para pedir un diálogo. Fuera del provider lanza un error claro, para
 *  que el fallo se note al tocar el botón y no como una promesa que nunca se
 *  resuelve. */
export function useDialogos(): DialogosApi {
  const api = useContext(Contexto);
  if (!api) {
    throw new Error("useDialogos se usa fuera de <DialogosProvider>; falta montarlo en app/(app)/layout.tsx.");
  }
  return api;
}

export default function DialogosProvider({ children }: { children: ReactNode }) {
  const [peticion, setPeticion] = useState<Peticion | null>(null);
  // Quién está esperando la respuesta. Se guarda fuera del estado para que
  // cerrar la ventana resuelva la promesa sin volver a pintar.
  const resolver = useRef<((aceptado: boolean) => void) | null>(null);
  // Botón que recibe el foco al abrirse la ventana.
  const botonAccion = useRef<HTMLButtonElement>(null);

  /** Cierra la ventana y entrega la respuesta a quien la pidió. */
  const cerrar = useCallback((aceptado: boolean) => {
    setPeticion(null);
    const pendiente = resolver.current;
    resolver.current = null;
    pendiente?.(aceptado);
  }, []);

  /** Abre una ventana y espera al usuario. Si ya había otra abierta, esa se
   *  cierra como cancelada para no dejar una promesa sin resolver (no
   *  debería pasar: las peticiones van en cadena, una detrás de otra). */
  const abrir = useCallback((nueva: Peticion) => {
    resolver.current?.(false);
    resolver.current = null;
    return new Promise<boolean>((res) => {
      resolver.current = res;
      setPeticion(nueva);
    });
  }, []);

  const confirmar = useCallback(
    (pedido: PedidoConfirmacion) => abrir({ tipo: "confirmar", ...pedido }),
    [abrir],
  );

  const avisar = useCallback(
    async (mensaje: string, titulo = "Aviso") => {
      await abrir({ tipo: "avisar", titulo, mensaje });
    },
    [abrir],
  );

  const api = useMemo(() => ({ confirmar, avisar }), [confirmar, avisar]);

  const confirmacion = peticion?.tipo === "confirmar" ? peticion : null;
  const aviso = peticion?.tipo === "avisar" ? peticion : null;

  // Mientras la ventana está abierta: no se puede arrastrar la página de
  // fondo, Esc la cierra (como cancelar) y el foco cae en el botón de la
  // acción para que se pueda confirmar con el teclado.
  useEffect(() => {
    if (!peticion) return;

    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const alPresionarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        cerrar(false);
      }
    };
    document.addEventListener("keydown", alPresionarTecla);
    const enfocar = window.requestAnimationFrame(() => botonAccion.current?.focus());

    return () => {
      window.cancelAnimationFrame(enfocar);
      document.removeEventListener("keydown", alPresionarTecla);
      document.body.style.overflow = overflowAnterior;
    };
  }, [peticion, cerrar]);

  // Círculo de color junto al título: azul para un aviso, rojo para una
  // acción destructiva, verde para una confirmación normal. Es el mismo
  // lenguaje de color de las píldoras de estado.
  const colorIcono = aviso
    ? "bg-azulclaro text-azul"
    : confirmacion?.peligro
      ? "bg-rojoclaro text-rojo"
      : "bg-verdeclaro text-verde";
  const icono = aviso ? "i" : confirmacion?.peligro ? "!" : "?";

  return (
    <Contexto.Provider value={api}>
      {children}
      {peticion && (
        <div
          // .no-imprimir: un diálogo nunca debe salir en el papel.
          className="no-imprimir fixed inset-0 z-[1100] flex items-center justify-center bg-tinta/90 p-3 backdrop-blur-sm"
          onMouseDown={(evento) => {
            // Clic en el fondo = cancelar (o cerrar el aviso).
            if (evento.target === evento.currentTarget) cerrar(false);
          }}
        >
          <div
            role={confirmacion ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="titulo-dialogo"
            aria-describedby="cuerpo-dialogo"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-borde bg-superficie shadow-2xl"
          >
            <div className="flex items-start gap-3 border-b border-borde px-5 py-4">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${colorIcono}`}
              >
                {icono}
              </span>
              <h2 id="titulo-dialogo" className="font-sora text-base font-semibold leading-6 text-tinta">
                {peticion.titulo}
              </h2>
            </div>

            <div id="cuerpo-dialogo" className="whitespace-pre-line px-5 py-4 text-sm text-tinta">
              {peticion.mensaje}
            </div>

            <div className="flex flex-wrap justify-end gap-2 px-5 pb-4">
              {confirmacion ? (
                <>
                  <button type="button" className="btn-secundario" onClick={() => cerrar(false)}>
                    {confirmacion.textoCancelar || "Cancelar"}
                  </button>
                  <button
                    ref={botonAccion}
                    type="button"
                    className={confirmacion.peligro ? "btn-peligro" : "btn"}
                    onClick={() => cerrar(true)}
                  >
                    {confirmacion.textoConfirmar || "Confirmar"}
                  </button>
                </>
              ) : (
                <button ref={botonAccion} type="button" className="btn" onClick={() => cerrar(true)}>
                  Aceptar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Contexto.Provider>
  );
}
