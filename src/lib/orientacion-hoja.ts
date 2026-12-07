// Orientación de la hoja impresa de la requisición (/ordenes/[id]/requisicion).
//
// El usuario elige si la hoja sale HORIZONTAL (Carta apaisado, el formato que
// siempre tuvo) o VERTICAL (Carta común). La elección vive en el navegador
// junto a las columnas (localStorage) y viaja al PDF del servidor en
// ?orientacion= para que el archivo salga igual a lo que se imprimió:
//
//   1. La página pinta la hoja y, con un <style> inyectado, manda el @page
//      que corresponde (ver requisicion/hoja-requisicion.tsx).
//   2. El PDF del servidor arma la página con la misma medida
//      (ver src/lib/pdf-requisicion.ts).

/** Las dos orientaciones que se le ofrecen al usuario. */
export type Orientacion = "horizontal" | "vertical";

/** Dónde se guarda la elección, en el navegador (igual que las columnas). */
export const CLAVE_ORIENTACION = "compras:orientacion-hoja";

/** Rótulo de cada opción en el panel de la hoja. */
export const ETIQUETAS_ORIENTACION: Record<Orientacion, string> = {
  horizontal: "Horizontal (Carta apaisado)",
  vertical: "Vertical (Carta)",
};

/**
 * Cualquier texto a una orientación válida: lo que venga de la URL
 * (?orientacion=), de lo guardado en el navegador o de un enlace viejo.
 * Solo "vertical" es vertical; todo lo demás cae a horizontal, que es el
 * formato de siempre, así ningún enlace anterior se rompe.
 */
export function orientacionDe(valor: unknown): Orientacion {
  return valor === "vertical" ? "vertical" : "horizontal";
}
