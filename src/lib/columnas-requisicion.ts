// Columnas de la hoja impresa de la requisición (/ordenes/[id]/requisicion).
//
// Un solo catálogo alimenta las TRES vistas de la misma hoja:
//
//   1. La página en pantalla, que el usuario manda a imprimir con "Imprimir".
//   2. El PDF que arma el servidor (requisicion/exportar-pdf).
//   3. El panel donde el usuario elige cuáles columnas se muestran y en qué
//      orden (ver requisicion/hoja-requisicion.tsx).
//
// Así la impresión y el archivo descargado nunca se contradicen: los dos
// reciben la MISMA lista de columnas, en el MISMO orden, elegida una sola
// vez. La elección viaja en `?columnas=` del PDF y se guarda en el navegador
// (localStorage) para las siguientes hojas.

/** Identificador de cada columna de la hoja. Es el valor que se guarda, se
 *  manda por la URL y se usa de clave en React. */
export type ColumnaRequisicion =
  | "no"
  | "descripcion"
  | "categoria"
  | "codigo"
  | "unidad"
  | "cantidad"
  | "programa"
  | "proveedor"
  | "estado";

/** Definición de una columna: qué dice arriba y cómo se dibuja. */
export type DefColumnaRequisicion = {
  id: ColumnaRequisicion;
  /** Texto del encabezado. */
  etiqueta: string;
  /** Clase de ancho fijo en pantalla; vacío = la tabla reparte el espacio
   *  entre las columnas que sí son flexibles. */
  ancho: string;
  /** Clases extra de la celda (mono, alineación…). */
  clase: string;
  /** Alineación del texto, tanto en pantalla como en el PDF. */
  alineacion: "izq" | "centro" | "der";
  /** Ancho BASE en el PDF. No se usa tal cual: los elegidos se escalan para
   *  llenar el ancho de la hoja (ver anchosPdf). */
  anchoPdf: number;
};

/** El formato físico, con "Estado" al final. Ese es el orden por omisión. */
export const COLUMNAS_REQUISICION: DefColumnaRequisicion[] = [
  { id: "no", etiqueta: "No.", ancho: "w-10", clase: "", alineacion: "centro", anchoPdf: 30 },
  { id: "descripcion", etiqueta: "Descripción del Artículo", ancho: "", clase: "", alineacion: "izq", anchoPdf: 70 },
  { id: "categoria", etiqueta: "Categoría", ancho: "w-28", clase: "", alineacion: "izq", anchoPdf: 80 },
  { id: "codigo", etiqueta: "Código", ancho: "w-24", clase: "font-mono", alineacion: "centro", anchoPdf: 56 },
  { id: "unidad", etiqueta: "Unidad", ancho: "w-24", clase: "", alineacion: "centro", anchoPdf: 56 },
  { id: "cantidad", etiqueta: "Cantidad", ancho: "w-20", clase: "", alineacion: "centro", anchoPdf: 56 },
  { id: "programa", etiqueta: "Programa", ancho: "", clase: "", alineacion: "izq", anchoPdf: 80 },
  { id: "proveedor", etiqueta: "Proveedor", ancho: "", clase: "", alineacion: "izq", anchoPdf: 60 },
  // "Estado" es la columna más angosta de contenido pero la más alta: lleva
  // un estado por renglón ("Gestionado: 2\nComprado: 1"). whitespace-pre-line
  // hace que en pantalla se respeten esos saltos; en el PDF los maneja partir().
  { id: "estado", etiqueta: "Estado", ancho: "", clase: "whitespace-pre-line", alineacion: "izq", anchoPdf: 96 },
];

const POR_ID = new Map<string, DefColumnaRequisicion>(COLUMNAS_REQUISICION.map((c) => [c.id, c]));

/** Definición de una columna; nunca devuelve null (un id desconocido cae al
 *  primero, para que una lista vieja en la URL no rompa el PDF). */
export function definicionDe(id: string): DefColumnaRequisicion {
  return POR_ID.get(id) ?? COLUMNAS_REQUISICION[0];
}

/* ------------------------------------------------------------------ *
 *  Lo que muestra cada celda: un renglón YA traducido a texto.
 * ------------------------------------------------------------------ */

/** Un renglón de la hoja, con todo escrito de una vez (unidad, programa y
 *  dependencia los traduce quien arma la lista: la página o la ruta del PDF,
 *  así las dos dicen lo mismo). */
export type RenglonHoja = Record<ColumnaRequisicion, string>;

/** El texto de una celda: el renglón tiene una llave por cada columna. */
export function valorDeColumna(id: ColumnaRequisicion, r: RenglonHoja): string {
  return r[id];
}

/* ------------------------------------------------------------------ *
 *  La elección del usuario: qué columnas se ven y en qué orden.
 * ------------------------------------------------------------------ */

/** Una columna del panel: su id y si está marcada. El ARREGLO es el orden
 *  en que se pintan, así que sirve para las dos cosas a la vez. */
export type EstadoColumna = { id: ColumnaRequisicion; visible: boolean };

/** Formato completo, en el orden del formato físico. */
export const COLUMNAS_POR_OMISION: EstadoColumna[] = COLUMNAS_REQUISICION.map((c) => ({
  id: c.id,
  visible: true,
}));

/**
 * Pasa lo guardado (o lo que venga) a una lista válida: descarta ids que ya
 * no existen, no repite ninguno y AGREGA al final las columnas nuevas que el
 * guardado no conoce, para que una columna como "Estado" aparezca en las
 * hojas guardadas antes de que existiera.
 *
 * Además garantiza que al menos una quede marcada: una hoja sin columnas no
 * tendría tabla.
 */
export function normalizarEstadoColumnas(valor: unknown): EstadoColumna[] {
  const entrada = Array.isArray(valor) ? valor : [];
  const salida: EstadoColumna[] = [];
  const vistos = new Set<string>();

  for (const item of entrada) {
    if (!item || typeof item !== "object") continue;
    const id = String((item as { id?: unknown }).id ?? "");
    if (vistos.has(id) || !POR_ID.has(id)) continue;
    vistos.add(id);
    salida.push({ id: id as ColumnaRequisicion, visible: (item as { visible?: unknown }).visible !== false });
  }

  for (const c of COLUMNAS_REQUISICION) {
    if (!vistos.has(c.id)) salida.push({ id: c.id, visible: true });
  }

  if (!salida.some((c) => c.visible)) salida[0].visible = true;
  return salida;
}

/**
 * Columnas visibles, en orden, a partir del parámetro `?columnas=` de la
 * URL del PDF. Sin parámetro (un enlace viejo) sale el formato completo.
 */
export function columnasDeUrl(valor: string | null | undefined): DefColumnaRequisicion[] {
  const ids: ColumnaRequisicion[] = [];
  if (valor) {
    const vistos = new Set<string>();
    for (const parte of valor.split(",")) {
      const id = parte.trim();
      if (!POR_ID.has(id) || vistos.has(id)) continue;
      vistos.add(id);
      ids.push(id as ColumnaRequisicion);
    }
  }
  if (!ids.length) return COLUMNAS_POR_OMISION.filter((c) => c.visible).map((c) => definicionDe(c.id));
  return ids.map(definicionDe);
}

/**
 * Anchos de las columnas elegidas, escalados para llenar exactamente el
 * ancho útil de la hoja (el PDF dibuja los bordes hasta ese ancho, así que
 * la suma tiene que darlo).
 *
 * Con las 8 columnas originales los anchos sumaban el ancho justo; al meter
 * una novena o al quitar varias, escalar proporcionalmente mantiene la tabla
 * entera dentro del papel sin dejar hueco a la derecha.
 */
export function anchosPdf(ids: ColumnaRequisicion[], anchoTotal: number): number[] {
  const bases = ids.map((id) => definicionDe(id).anchoPdf);
  const suma = bases.reduce((a, b) => a + b, 0) || 1;
  const escala = anchoTotal / suma;
  return bases.map((b) => b * escala);
}
