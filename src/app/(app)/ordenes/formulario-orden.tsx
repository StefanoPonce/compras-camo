"use client";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { EstadoForm } from "../actions";
import { useDialogos } from "../dialogos";
import ImagenMaterial from "../imagen-material";
import AdjuntoRenglon from "./adjunto-renglon";
import { PROGRAMAS } from "@/lib/programas";
import { DEPENDENCIAS, textoDependencia } from "@/lib/dependencias";
import { UNIDADES, etiquetaUnidad, normalizarUnidad } from "@/lib/unidades";
import { ordenarMateriales } from "@/lib/materiales-filtros";

type MaterialOrden = {
  id: number;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  imagenUrl: string | null;
  proveedor: { id: number; nombre: string } | null;
};

export type LineaOrden = {
  materialId: number | "";
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  cantidad: number;
  /** Programa de ESTE renglón, como código corto ("2.2"). */
  programa: string;
  /** Proveedor elegido para este renglón. Vacío = el material no tiene
   *  proveedor asignado y hay que escogerlo en la columna Proveedor. */
  proveedorId: number | "";
  imagenUrl: string | null;
  /** Adjunto que ya tenía este renglón guardado (al editar una requisición). */
  adjuntoUrl: string | null;
  adjuntoNombre: string | null;
};

type InicialOrden = {
  dependencia: string;
  /** Área que pide el material (dato nuevo; las requisiciones viejas van vacías). */
  area: string;
  lugar: string;
  justificacion: string;
  lineas: LineaOrden[];
};

type Proveedor = { id: number; nombre: string };

type FormularioProps = {
  accion: (prev: EstadoForm, datos: FormData) => Promise<EstadoForm>;
  materiales: MaterialOrden[];
  proveedores: Proveedor[];
  inicial?: InicialOrden;
  cancelarHref?: string;
  textoEnviar?: string;
  /** Muestra el botón de guardar como borrador. Se oculta al editar una
   *  requisición que ya se envió (aprobada), porque esa no vuelve a borrador. */
  permitirBorrador?: boolean;
  /** Exige el campo "Área de" al enviar. Se usa al crear una requisición
   *  nueva; al editar una vieja no se pide, porque puede haberse guardado
   *  antes de que este dato fuera obligatorio. La dependencia ya es
   *  obligatoria en ambos casos (se elige en el desplegable). */
  exigirArea?: boolean;
  /** ¿Muestra la columna "Proveedor" de cada renglón? Sale del permiso
   *  `session.user.veCampoProveedor` (ver src/lib/permisos.ts): quien no lo
   *  tiene ve el cuadro sin esa columna. Por omisión sí, para que una página
   *  que no lo pase no cambie de aspecto. */
  puedeProveedor?: boolean;
};

function lineaVacia(): LineaOrden {
  return {
    materialId: "", codigo: "", nombre: "", categoria: "", unidad: "",
    cantidad: 1, programa: "", proveedorId: "", imagenUrl: null,
    adjuntoUrl: null, adjuntoNombre: null,
  };
}

/** El <select> de unidad, que se pinta una vez por renglón. */
function SelectUnidad({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  // Si el renglón trae una unidad que no está en el catálogo (alguien la
  // inventó), se agrega arriba para no perderla al guardar.
  const lista = UNIDADES.includes(valor as never) ? [...UNIDADES] : [valor, ...UNIDADES];
  return (
    <select
      className="campo-input"
      name="unidad"
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      title={valor && !UNIDADES.includes(valor as never) ? "Unidad fuera del catálogo: " + valor : "Unidad de medida"}
    >
      {lista.map((u) => (
        <option key={u} value={u}>{etiquetaUnidad(u)}</option>
      ))}
    </select>
  );
}

function BotonEnviar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending} name="intento" value="enviar">{pending ? "Enviando…" : texto}</button>;
}

/** Botón de "Guardar borrador": deja la requisición a medias sin exigir lo que
 *  falte, para retomarla más adelante. Viaja en el mismo formulario, así que
 *  `formNoValidate` desactiva los campos `required` del navegador (si no, no
 *  dejaría guardar un borrador sin dependencia o sin programa). El campo
 *  `intento=borrador` le dice al servidor que no es un envío. */
function BotonBorrador() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-secundario" disabled={pending} name="intento" value="borrador" formNoValidate>
      {pending ? "Guardando…" : "Guardar borrador"}
    </button>
  );
}

/** El <select> de programa, que se pinta una vez por renglón. */
function SelectPrograma({
  valor,
  onChange,
  id,
}: {
  valor: string;
  onChange: (valor: string) => void;
  id: string;
}) {
  return (
    <select className="campo-input" name="programa" required value={valor} onChange={(e) => onChange(e.target.value)} id={id}>
      <option value="">Elige un programa…</option>
      {PROGRAMAS.map((grupo) => (
        <optgroup key={grupo.grupo} label={grupo.grupo}>
          {grupo.programas.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.codigo} {p.nombre}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export default function FormularioOrden({ accion, materiales, proveedores, inicial, cancelarHref = "/ordenes", textoEnviar = "Enviar requisición", permitirBorrador = true, exigirArea = false, puedeProveedor = true }: FormularioProps) {
  const [estado, envia] = useFormState(accion, { error: null });
  const { confirmar } = useDialogos();
  // Marca de que el usuario ya aceptó el envío y el formulario se está
  // reenviando a propósito (ver confirmarEnvio).
  const yaConfirmado = useRef(false);
  // Un borrador puede haberse guardado sin ningún material, y `[]` es
  // verdadero en JavaScript: sin el largo, una lista vacía dejaría la tabla
  // sin filas y no habría dónde escribir. Se cae a una fila en blanco.
  const [lineas, setLineas] = useState<LineaOrden[]>(
    inicial?.lineas?.length ? inicial.lineas : [lineaVacia()]
  );
  const [avisoAdjunto, setAvisoAdjunto] = useState("");

  function cambiar(i: number, cambios: Partial<LineaOrden>) {
    setLineas((prev) => {
      const copia = [...prev];
      copia[i] = { ...copia[i], ...cambios };
      return copia;
    });
  }

  function alElegirMaterial(i: number, valor: string) {
    const nuevoId = Number(valor);
    const m = materiales.find((x) => x.id === nuevoId);
    if (!m) {
      cambiar(i, { materialId: "", codigo: "", nombre: "", categoria: "", unidad: "", proveedorId: "", imagenUrl: null });
      return;
    }
    const l = lineas[i];
    cambiar(i, {
      materialId: m.id,
      codigo: m.codigo,
      nombre: m.nombre,
      categoria: m.categoria,
      // Al elegir un material se propone la unidad del catálogo. El solicitante
      // puede cambiarla si va a comprar distinto; si este renglón ya tenía una
      // elegida, se respeta su elección.
      unidad: l.materialId === m.id ? l.unidad : normalizarUnidad(m.unidad),
      // Al cambiar de material se toma su proveedor; si no tiene, queda vacío y
      // hay que elegirlo en la columna Proveedor. El programa y el adjunto NO
      // se tocan: son de este renglón, no del material.
      proveedorId: l.materialId === m.id ? l.proveedorId : (m.proveedor?.id ?? ""),
      imagenUrl: m.imagenUrl,
    });
  }

  function agregar() { setLineas((p) => [...p, lineaVacia()]); }
  function quitar(i: number) { setLineas((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : p)); }

  // La lista desplegable va en orden alfabético del nombre, en español y sin
  // distinguir mayúsculas ni tildes: "agua" antes que "Agua de 12 onz" antes
  // que "Te". El servidor ya la trae ordenada por nombre, pero esa ordenación
  // la hace la base de datos con su propia regla; aquí se reordena para que el
  // resultado no dependa del idioma del servidor.
  //
  // El catálogo trae 12 parejas de productos con el mismo nombre y código
  // distinto: a esos se les agrega el código entre paréntesis, para que se
  // pueda distinguir cuál se eligió. El resto se muestra solo con su nombre.
  const materialesOrdenados = useMemo(() => {
    const repetidos = new Set<string>();
    const vistos = new Set<string>();
    for (const m of materiales) {
      const clave = m.nombre.toLocaleLowerCase("es");
      if (vistos.has(clave)) repetidos.add(clave);
      vistos.add(clave);
    }

    return ordenarMateriales(materiales).map((m) => {
      const clave = m.nombre.toLocaleLowerCase("es");
      return { ...m, etiqueta: repetidos.has(clave) ? `${m.nombre} (${m.codigo})` : m.nombre };
    });
  }, [materiales]);

  // Sin importes: el resumen es la suma de unidades pedidas.
  const unidades = lineas.reduce((s, l) => s + Number(l.cantidad || 0), 0);
  const elegidos = lineas.filter((l) => l.materialId).length;
  const sinPrograma = lineas.filter((l) => l.materialId && !l.programa).length;
  // El proveedor es opcional: si ningún renglón lo trae, la requisición se
  // guarda sin él y en la consolidación sale en un grupo aparte.

  // Columnas del cuadro: cuando el usuario no ve el campo Proveedor, la
  // columna desaparece entera (encabezado y select) y el resto se recorre.
  //
  // Adjuntar va con ancho FIJO (112px): antes era "1.2fr" y se comía ~270px
  // de la tarjeta para mostrar un botón de 67px, lo que dejaba un hueco enorme
  // entre "Adjuntar" y la equis de quitar. Ese ancho ahora lo ganan Producto,
  // Categoría y Programa.
  const columnasRejilla = [
    "40px",
    "minmax(0, 2.4fr)",
    "minmax(0, 1fr)",
    "64px",
    "92px",
    "minmax(0, 1.3fr)",
    ...(puedeProveedor ? ["minmax(0, 1fr)"] : []),
    "112px",
    "30px",
  ].join(" ");

  // Solo el envío definitivo pide confirmación. "Guardar borrador" no, porque
  // no bloquea la requisición ni exige completar todo.
  //
  // La confirmación ya no es una ventana del navegador (que frenaba el envío
  // sola): hay que cortarlo en el momento y volver a mandarlo cuando el
  // usuario acepte. requestSubmit vuelve a disparar el envío con el MISMO
  // botón, así que el servidor recibe "intento=enviar" igual que en un clic
  // normal y los botones siguen mostrando "Enviando…".
  async function confirmarEnvio(e: FormEvent<HTMLFormElement>) {
    // Segunda pasada: el usuario ya aceptó, se deja enviar sin volver a preguntar.
    if (yaConfirmado.current) {
      yaConfirmado.current = false;
      return;
    }

    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === "borrador") return;

    const form = e.currentTarget;
    const detalle = elegidos === 1 ? "1 material" : `${elegidos} materiales`;
    const esEnvio = textoEnviar.toLocaleLowerCase("es").includes("enviar");
    const pregunta = esEnvio
      ? "¿Seguro que quieres enviar esta requisición?"
      : "¿Seguro que quieres guardar los cambios de esta requisición?";
    const nota = esEnvio
      ? "Una vez enviada no se podrá editar a menos que sea rechazada."
      : "Al guardar, la requisición vuelve a revisión con los materiales actualizados.";

    e.preventDefault();
    const ok = await confirmar({
      titulo: esEnvio ? "Enviar requisición" : "Guardar cambios",
      mensaje:
        `${pregunta}\n\n` +
        `Materiales: ${detalle} (${unidades} unidad(es) en total).\n\n` +
        nota,
      textoConfirmar: esEnvio ? "Enviar requisición" : "Guardar",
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

  return (
    <form action={envia} onSubmit={confirmarEnvio} className="tarjeta p-5 grid gap-3.5 w-full">
      {estado.error && <div className="bg-rojoclaro text-rojo text-sm px-3 py-2 rounded-lg">{estado.error}</div>}

      <div className="grid sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-sm text-tinta2 mb-1.5 font-medium">
            Dependencia <span className="text-rojo">(obligatoria)</span>
          </label>
          {/* El solicitante elige libremente la dependencia en el desplegable. */}
          <select className="campo-input" name="dependencia" required defaultValue={inicial?.dependencia || ""}>
            <option value="">Selecciona una dependencia…</option>
            {DEPENDENCIAS.map((d) => (
              <option key={d.valor} value={d.valor}>
                {d.etiqueta}
              </option>
            ))}
            {/* Una dependencia vieja que no está en el catálogo (requisiciones
                guardadas con texto libre): se muestra igual para no perderla al
                volver a guardar. */}
            {inicial?.dependencia && !DEPENDENCIAS.some((d) => d.valor === inicial.dependencia) && (
              <option value={inicial.dependencia}>{textoDependencia(inicial.dependencia)}</option>
            )}
          </select>
        </div>
        {/* El área que pide el material: texto libre, se muestra arriba de la
            requisición cuando se visualiza. En una requisición nueva es
            obligatoria (el servidor también la exige al enviar). */}
        <div>
          <label className="block text-sm text-tinta2 mb-1.5 font-medium" htmlFor="area">
            Área de {exigirArea && <span className="text-rojo">(obligatoria)</span>}
          </label>
          <input
            id="area"
            className="campo-input"
            name="area"
            required={exigirArea}
            defaultValue={inicial?.area || ""}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-sm text-tinta2 mb-1.5 font-medium">Observaciones</label>
          <input className="campo-input" name="justificacion" defaultValue={inicial?.justificacion || ""} />
        </div>
      </div>

      <div className="overflow-x-auto">
        <label className="block text-sm text-tinta2 mb-1.5 font-medium">Productos y materiales</label>
        <p className="text-xs text-tinta2 mb-2">
          Elige cada producto o material de la lista; su categoría y unidad se llenan solos. Elige el programa al que
          se carga cada material: una misma requisición puede llevar materiales de programas distintos.
          {puedeProveedor && " El proveedor es opcional."} En la columna <strong>Adjuntar</strong>
          {puedeProveedor ? ", después del proveedor, " : " "}puedes subir una foto o un documento (PDF, hasta 8 MB)
          de ese material.
        </p>

        {/* Todo el cuadro entra en la tarjeta sin arrastre horizontal: las
            columnas flexibles usan minmax(0, …) y las celdas min-w-0 (ver
            .rejilla-renglon en globals.css), de modo que se encogen con el
            ancho disponible en vez de forzar la barra de abajo. Adjuntar va
            después de Proveedor. */}
        <div
          className="rejilla-renglon grid gap-x-2 gap-y-1.5 mb-1.5 items-center"
          style={{ gridTemplateColumns: columnasRejilla }}
        >
          <div className="text-xs text-tinta2 font-semibold">Imagen</div>
          <div className="text-xs text-tinta2 font-semibold">Producto / material</div>
          <div className="text-xs text-tinta2 font-semibold">Categoría</div>
          <div className="text-xs text-tinta2 font-semibold text-right">Cant.</div>
          <div className="text-xs text-tinta2 font-semibold">Unidad</div>
          <div className="text-xs text-tinta2 font-semibold">Programa</div>
          {puedeProveedor && <div className="text-xs text-tinta2 font-semibold">Proveedor</div>}
          {/* Encabezado centrado: el botón de abajo va centrado en su columna
              para que quede alineado con su texto. */}
          <div className="text-xs text-tinta2 font-semibold text-center">Adjuntar</div>
          <div></div>

          {lineas.map((l, i) => (
            <div key={i} className="contents">
              {/* La foto del catálogo del material. El adjunto del solicitante
                  va al final del renglón, en la columna Adjuntar. */}
              <ImagenMaterial src={l.imagenUrl} alt={l.nombre || "Material elegido"} className="h-9 w-9" />

              <select
                className="campo-input font-mono"
                name="materialId"
                value={l.materialId === "" ? "" : String(l.materialId)}
                onChange={(e) => alElegirMaterial(i, e.target.value)}
              >
                <option value="">Elige un material…</option>
                {materialesOrdenados.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.etiqueta}
                  </option>
                ))}
              </select>

              <input
                className="campo-input"
                placeholder="Categoría"
                value={l.categoria}
                readOnly
                tabIndex={-1}
                title="La categoría proviene del catálogo de materiales"
              />

              <input
                className="campo-input text-right"
                type="number"
                name="cantidad"
                min={1}
                value={l.cantidad}
                onChange={(e) => cambiar(i, { cantidad: Number(e.target.value) })}
              />

              <SelectUnidad valor={l.unidad} onChange={(valor) => cambiar(i, { unidad: valor })} />

              <SelectPrograma
                valor={l.programa}
                onChange={(valor) => cambiar(i, { programa: valor })}
                id={"programa-" + i}
              />

              {puedeProveedor && (
                <select
                  className="campo-input"
                  name="proveedorId"
                  value={l.proveedorId === "" ? "" : String(l.proveedorId)}
                  onChange={(e) => cambiar(i, { proveedorId: e.target.value === "" ? "" : Number(e.target.value) })}
                >
                  <option value="">Elige proveedor (opcional)…</option>
                  {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              )}

              {/* Subir la foto o el documento del material, después del proveedor. */}
              <AdjuntoRenglon
                indice={i}
                nombreArchivo={l.nombre}
                existente={l.adjuntoUrl}
                nombreExistente={l.adjuntoNombre}
                onMensaje={setAvisoAdjunto}
              />

              <button type="button" onClick={() => quitar(i)} className="border border-borde text-rojo rounded-lg h-9" aria-label="Quitar">×</button>
            </div>
          ))}
        </div>

        <button type="button" onClick={agregar} className="btn-secundario btn-chico">Agregar material</button>

        {avisoAdjunto && <p className="text-rojo text-xs mt-2">{avisoAdjunto}</p>}
      </div>

      <div className="flex items-center gap-2 flex-wrap text-sm">
        <span className="text-tinta2">Total de unidades:</span>
        <strong className="font-sora text-lg">{unidades.toLocaleString("es-HN")}</strong>
        <span className="text-tinta2 text-xs">({elegidos} material(es) elegido(s))</span>
        {sinPrograma > 0 && (
          <span className="text-rojo text-xs">
            · falta elegir el programa de {sinPrograma} material(es)
          </span>
        )}
      </div>

      <p className="text-xs text-rojo italic">
        {permitirBorrador
          ? "Puedes guardarla como borrador y completarla más tarde sin perder lo escrito. Una vez enviada la Requisición no se podrá editar a menos que sea rechazada."
          : "Una vez enviada la Requisición no se podrá editar a menos que sea rechazada."}
      </p>

      <div className="flex gap-2 justify-end flex-wrap">
        <a href={cancelarHref} className="btn-secundario">Cancelar</a>
        {permitirBorrador && <BotonBorrador />}
        <BotonEnviar texto={textoEnviar} />
      </div>
    </form>
  );
}
