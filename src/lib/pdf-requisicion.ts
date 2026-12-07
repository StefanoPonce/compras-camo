// PDF de UNA requisición (/ordenes/[id]/requisicion).
//
// Reproduce la HOJA tal como sale con "Imprimir", en la ORIENTACIÓN que el
// usuario eligió en la hoja (horizontal = A4 apaisado, el formato de siempre;
// vertical = A4 común), con margen de 12mm (lo que fija @page) y la tarjeta
// con su borde gris y su relleno de 32px: centrada de 768px en horizontal y
// a todo el ancho útil en vertical (así la pinta globals.css con la clase
// .hoja-vertical). La tabla sale con el mismo aspecto que le da el navegador:
// cabecera en blanco con texto en negrita, letra de 14px, relleno de 8x4px y
// los anchos de columna reescalados a la hoja. Así el archivo descargado se
// ve igual que el papel, pase lo que pase con la orientación.
//
// Existe para que el botón "Exportar a PDF" descargue ese mismo documento
// como archivo normal, sin depender del diálogo de impresión del navegador
// ni de que la máquina tenga una impresora "Guardar como PDF".
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib";
import { partir, seguro } from "@/lib/exportar-pdf";
import {
  anchosPdf,
  valorDeColumna,
  type DefColumnaRequisicion,
  type RenglonHoja,
} from "@/lib/columnas-requisicion";
import type { Orientacion } from "@/lib/orientacion-hoja";

/** Lo que se dibuja de cada renglón: ya traducido a texto (la ruta de
 *  descarga es la que traduce unidad, programa y dependencia, igual que
 *  hace la página, para que las dos digan lo mismo). */
export type ItemRequisicionPdf = RenglonHoja;

export type DatosRequisicionPdf = {
  folio: string;
  /** "19 de noviembre de 2026" — ya formateada como la imprime la página. */
  fecha: string;
  area: string;
  dependencia: string;
  justificacion: string;
  /** La firma del medio cambia de título según cómo terminó la requisición. */
  esRechazada: boolean;
  solicitadoPor: { nombre: string; fecha: string };
  aprobadoPor: { nombre: string; fecha: string };
  recibidoPor: { nombre: string; fecha: string };
  /** Columnas elegidas por el usuario (?columnas= de la URL), en su orden.
   *  Son las mismas que imprime la pantalla, así que el archivo sale igual
   *  a lo que se ve. */
  columnas: DefColumnaRequisicion[];
  /** Orientación elegida en la hoja (?orientacion= de la URL): manda el
   *  tamaño de la página y cuánto ancho le queda a la tarjeta. */
  orientacion: Orientacion;
  items: ItemRequisicionPdf[];
};

/* Colores de la interfaz (tailwind.config.ts). */
const TINTA = rgb(0x17 / 255, 0x21 / 255, 0x1e / 255);
const TINTA2 = rgb(0x5a / 255, 0x66 / 255, 0x61 / 255);
/** Borde de .tarjeta tal como lo pinta @media print (color "borde" apagado). */
const BORDE_TARJETA = rgb(0xb8 / 255, 0xc0 / 255, 0xb8 / 255);

/* ------------------------------------------------------------------ *
 *  Geometría de la hoja impresa (globals.css @media print + el <style>
 *  que inyecta la página según la orientación elegida):
 *    @page { size: A4 landscape|portrait; margin: 12mm }
 *    main  { margin/padding: 0 }  →  la tarjeta manda.
 *
 *  En HORIZONTAL todo queda como siempre: página de 841.89x595.28 y la
 *  tarjeta de 768px (576pt) centrada. En VERTICAL la página se da vuelta
 *  (595.28x841.89) y la tarjeta llena el ancho útil (globals.css le quita
 *  el tope de max-w-3xl con la clase .hoja-vertical), así que todo lo que
 *  cuelgue de estos números se recalcula solo: tabla, observaciones y
 *  firmas se estrechan al nuevo ancho y las páginas siguen saliendo
 *  completas porque la altura también cambió.
 * ------------------------------------------------------------------ */
const MARGEN = 34.02; // @page margin: 12mm
const TARJETA_BORDE = 0.75; // borde 1px de .tarjeta
const TARJETA_PAD = 24; // padding p-8 (32px) de la tarjeta

function geometria(o: Orientacion) {
  const vertical = o === "vertical";
  const anchoPagina = vertical ? 595.28 : 841.89; // A4 / A4 apaisado
  const altoPagina = vertical ? 841.89 : 595.28;
  const anchoImp = anchoPagina - MARGEN * 2;
  // .tarjeta sobre max-w-3xl (768px) en horizontal; en vertical, a todo lo
  // que deja la página (lo que imprime .hoja-vertical en pantalla y papel).
  const tarjetaAncho = vertical ? anchoImp : 576;
  const tarjetaX = MARGEN + (anchoImp - tarjetaAncho) / 2;
  const tarjetaTop = altoPagina - MARGEN;
  const contenidoX = tarjetaX + TARJETA_BORDE + TARJETA_PAD;
  return {
    anchoPagina,
    altoPagina,
    tarjetaAncho,
    tarjetaX,
    tarjetaTop,
    /** Adónde llega el contenido por abajo (el piso de la tarjeta). */
    piso: MARGEN + TARJETA_BORDE + TARJETA_PAD,
    contenidoX,
    contenidoAncho: tarjetaAncho - (TARJETA_BORDE + TARJETA_PAD) * 2,
    centro: tarjetaX + tarjetaAncho / 2,
  };
}

/* ------------------------------------------------------------------ *
 *  Tabla de materiales: las mismas medidas del navegador (text-sm =
 *  14px → 10.5pt, line-height 20px → 15pt, px-2 py-1 → 6x3pt, borde
 *  1px → 0.75pt). Los títulos y el ORDEN de las columnas salen de la
 *  elección del usuario (?columnas=), que es la misma que pinta la
 *  pantalla; los anchos se reescalan con anchosPdf para llenar el ancho
 *  de la hoja pase lo que pase con la cantidad de columnas. Los que se
 *  dan por ancho fijo en la página (w-10, w-28…) van tal cual en pantalla
 *  y aquí se reparten igual de proporcional. Cabecera en BLANCO con texto
 *  en negrita: th sin clase, igual que en pantalla.
 * ------------------------------------------------------------------ */
const FUENTE_TABLA = 10.5; // text-sm (14px)
const RENGLON = 15; // line-height 20px
const PAD_X = 6; // px-2
const PAD_Y = 3; // py-1
const BORDE_TABLA = 0.75; // border 1px
const ALTO_VACIA = 33; // py-3 + &nbsp; de las filas de relleno

/** Logo de la fundación (public/logo-camo.png), listo para dibujar.
 *  Devuelve null si no está o no se puede leer: la hoja se arma igual. */
async function cargarLogo(pdf: PDFDocument): Promise<{ imagen: PDFImage; ancho: number; alto: number } | null> {
  const ruta = join(process.cwd(), "public", "logo-camo.png");
  try {
    const bytes = await readFile(ruta);
    // A veces el archivo llega con extensión .png pero es JPEG: se intenta
    // uno y luego el otro para que un archivo mal nombrado no rompa la baja.
    try {
      const imagen = await pdf.embedPng(bytes);
      return ajustar(imagen);
    } catch {
      const imagen = await pdf.embedJpg(bytes);
      return ajustar(imagen);
    }
  } catch (e) {
    console.warn("crearRequisicionPdf: no se pudo cargar public/logo-camo.png", e);
    return null;
  }

  /** object-contain dentro de la caja h-16 w-16 (64px = 48pt) de la pantalla. */
  function ajustar(imagen: PDFImage) {
    const caja = 48; // 64px a 96dpi
    const escala = Math.min(caja / imagen.width, caja / imagen.height);
    return { imagen, ancho: imagen.width * escala, alto: imagen.height * escala };
  }
}

export async function crearRequisicionPdf(datos: DatosRequisicionPdf): Promise<Uint8Array> {
  // La página manda la medida: horizontal o vertical, según lo que eligió
  // el usuario en la hoja (?orientacion= de la URL).
  const {
    anchoPagina: ANCHO_PAGINA,
    altoPagina: ALTO_PAGINA,
    tarjetaAncho: TARJETA_ANCHO,
    tarjetaX: TARJETA_X,
    tarjetaTop: TARJETA_TOP,
    piso: PISO,
    contenidoX: CONTENIDO_X,
    contenidoAncho: CONTENIDO_ANCHO,
    centro: CENTRO,
  } = geometria(datos.orientacion);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Requisición ${datos.folio}`);
  pdf.setAuthor("Fundación CAMO");
  pdf.setCreator("Sistema de compras · Fundación CAMO");
  pdf.setCreationDate(new Date());

  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await cargarLogo(pdf);

  let pagina = pdf.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
  // Primera página: el contenido empieza debajo del padding superior de la
  // tarjeta. Las continuaciones arrancan en el borde superior de la página
  // (la tarjeta se fragmenta sin repetir su padding).
  let y = TARJETA_TOP - TARJETA_BORDE - TARJETA_PAD;

  /** Página nueva: la tarjeta continúa desde el margen superior. */
  function nuevaPagina() {
    pagina = pdf.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
    y = TARJETA_TOP;
  }

  /** Abre página nueva si el bloque no cabe hasta el piso de la tarjeta. */
  function asegurar(alto: number) {
    if (y - alto < PISO) nuevaPagina();
  }

  function centrado(texto: string, tamano: number, fuente: PDFFont, color = TINTA) {
    const t = seguro(texto);
    const ancho = fuente.widthOfTextAtSize(t, tamano);
    pagina.drawText(t, { x: CENTRO - ancho / 2, y, size: tamano, font: fuente, color });
  }

  /* ---------------------------------------------------------------- *
   *  Encabezado de la hoja: logo, nombre y tipo de documento.
   * ---------------------------------------------------------------- */
  if (logo) {
    const ancho = logo.ancho;
    const alto = logo.alto;
    pagina.drawImage(logo.imagen, { x: CENTRO - ancho / 2, y: y - alto, width: ancho, height: alto });
    y -= alto + 12;
  }

  centrado("Fundación CAMO - Honduras", 17, negrita);
  y -= 21;
  centrado("Requisición de Productos y Materiales", 11, negrita);
  y -= 16;
  centrado(`Área de: ${datos.area || "—"}`, 10.5, normal);
  y -= 20;

  /* ---------------------------------------------------------------- *
   *  Dependencia / Fecha / Folio, con la raya debajo de cada valor
   *  (igual que la tabla de dos filas de la pantalla).
   * ---------------------------------------------------------------- */
  const ALTO_FILA_DATO = 20;
  const X_VALOR1 = CONTENIDO_X + 86;
  const FIN_VALOR1 = CONTENIDO_X + 256;
  const X_FECHA_ETQ = CONTENIDO_X + 272;
  const X_VALOR2 = CONTENIDO_X + 319;
  const FIN_VALOR2 = CONTENIDO_X + CONTENIDO_ANCHO;

  function dato(xEtiqueta: number, etiqueta: string, xValor: number, valor: string, xFin: number, yBase: number) {
    pagina.drawText(seguro(etiqueta), { x: xEtiqueta, y: yBase, size: 10, font: negrita, color: TINTA });
    pagina.drawText(seguro(valor), { x: xValor, y: yBase, size: 10, font: normal, color: TINTA });
    // La raya es la del borde inferior de la celda de la pantalla.
    pagina.drawLine({
      start: { x: xValor, y: yBase - 4 },
      end: { x: xFin, y: yBase - 4 },
      thickness: 0.7,
      color: TINTA,
    });
  }

  asegurar(ALTO_FILA_DATO * 2 + 8);
  const fila1 = y - 13;
  dato(CONTENIDO_X, "Dependencia:", X_VALOR1, datos.dependencia || "—", FIN_VALOR1, fila1);
  dato(X_FECHA_ETQ, "Fecha:", X_VALOR2, datos.fecha, FIN_VALOR2, fila1);

  const fila2 = fila1 - ALTO_FILA_DATO;
  dato(CONTENIDO_X, "Folio:", X_VALOR1, datos.folio, FIN_VALOR1, fila2);
  y = fila2 - 22;

  /* ---------------------------------------------------------------- *
   *  Frase introductoria.
   * ---------------------------------------------------------------- */
  const intro =
    "Lista de productos, materiales, suministros, equipo médico, útiles de oficina u otros solicitados:";
  const lineasIntro = partir(intro, CONTENIDO_ANCHO, normal, 10);
  asegurar(lineasIntro.length * 13 + 8);
  for (const linea of lineasIntro) {
    y -= 13;
    pagina.drawText(seguro(linea), { x: CONTENIDO_X, y, size: 10, font: normal, color: TINTA });
  }
  y -= 8;

  /* ---------------------------------------------------------------- *
   *  Tabla de materiales. Mismas medidas que el navegador; filas
   *  vacías al final para completar la hoja, como en el formato físico.
   * ---------------------------------------------------------------- */
  const columnas = datos.columnas;
  const ids = columnas.map((c) => c.id);

  // Cada renglón ya trae TODAS las columnas con su texto (incluido el "No.",
  // que armaron la página y la ruta); aquí solo se quedan las elegidas y en
  // el orden en que el usuario las pidió.
  const filas: string[][] = datos.items.map((it) => ids.map((id) => valorDeColumna(id, it)));

  // Lo que va DESPUÉS de la tabla (observaciones y firmas) se mide antes de
  // dibujarla: así el relleno de la hoja sabe cuánto espacio dejar libre y no
  // empuja esos bloques a una segunda página.
  const lineasObs = partir(datos.justificacion || "", CONTENIDO_ANCHO - 20, normal, 9.5);
  const altoObs = Math.max(52, 18 + lineasObs.length * 12 + 12);

  // Medidas "apretables" para intentar que la hoja quepa en UNA página
  // cuando el contenido está cerca del borde: interlineado y letra de la
  // tabla, y alto de los recuadros de firma. Se aprietan más abajo SOLO si
  // hace falta (ver el ajuste después de definir altoDeFila).
  let renglon = RENGLON;
  let fuenteTabla = FUENTE_TABLA;
  let altoArriba = 78;
  let altoAbajo = 72;
  let reservaFinal = altoObs + 12 + altoArriba + altoAbajo + 8;

  const anchos = anchosPdf(ids, CONTENIDO_ANCHO);
  const alineaciones = columnas.map((c) => c.alineacion);

  function lineasDe(texto: string, i: number, fuente: PDFFont): string[] {
    return partir(texto, anchos[i] - PAD_X * 2, fuente, fuenteTabla);
  }

  /** Alto de una fila: la que necesitan sus celdas partidas, con un mínimo
   *  para que las vacías se vean como renglones de hoja. */
  function altoDeFila(textos: string[], fuente: PDFFont, minimo: number): number {
    let renglones = 1;
    textos.forEach((t, i) => {
      renglones = Math.max(renglones, lineasDe(t, i, fuente).length);
    });
    return Math.max(minimo, renglones * renglon + PAD_Y * 2);
  }

  // Ajuste a una página: se mide (sin dibujar) la tabla con el encabezado +
  // observaciones + firmas. Si no cabe, se aprieta un paso; si aún no, otro
  // más. Si de plano no cabe (requisición larga), se vuelve al tamaño normal
  // y sigue en otra página: apretar sin ganar la página solo empeora la letra.
  function alturaNecesaria(): number {
    const altoCab = altoDeFila(columnas.map((c) => c.etiqueta), negrita, renglon + PAD_Y * 2);
    const altoFilas = filas.reduce((a, t) => a + altoDeFila(t, normal, renglon + PAD_Y * 2), 0);
    return altoCab + altoFilas + 12 + altoObs + 12 + altoArriba + altoAbajo + 8;
  }
  if (y - PISO < alturaNecesaria()) {
    renglon = 13;
    altoArriba = 68;
    altoAbajo = 62;
  }
  if (y - PISO < alturaNecesaria()) {
    renglon = 12;
    fuenteTabla = 10;
    altoArriba = 62;
    altoAbajo = 60;
  }
  if (y - PISO < alturaNecesaria()) {
    // No se ganó nada: se queda la hoja cómoda de siempre.
    renglon = RENGLON;
    fuenteTabla = FUENTE_TABLA;
    altoArriba = 78;
    altoAbajo = 72;
  }
  reservaFinal = altoObs + 12 + altoArriba + altoAbajo + 8;

  /** Bordes de la fila: verticales (incluidos los extremos) y horizontal
   *  inferior. La superior la dibuja la fila anterior o el cierre de la
   *  tabla al empezar. */
  function bordesFila(alto: number) {
    let x = CONTENIDO_X;
    for (let i = 0; i < anchos.length - 1; i++) {
      x += anchos[i];
      pagina.drawLine({ start: { x, y }, end: { x, y: y - alto }, thickness: BORDE_TABLA, color: TINTA });
    }
    const fin = CONTENIDO_X + CONTENIDO_ANCHO;
    pagina.drawLine({ start: { x: CONTENIDO_X, y }, end: { x: CONTENIDO_X, y: y - alto }, thickness: BORDE_TABLA, color: TINTA });
    pagina.drawLine({ start: { x: fin, y }, end: { x: fin, y: y - alto }, thickness: BORDE_TABLA, color: TINTA });
    pagina.drawLine({ start: { x: CONTENIDO_X, y: y - alto }, end: { x: fin, y: y - alto }, thickness: BORDE_TABLA, color: TINTA });
  }

  function textoFila(textos: string[], fuente: PDFFont) {
    let x = CONTENIDO_X;
    textos.forEach((texto, i) => {
      const ancho = anchos[i];
      lineasDe(texto, i, fuente).forEach((linea, li) => {
        if (!linea) return;
        const w = fuente.widthOfTextAtSize(linea, fuenteTabla);
        let tx = x + PAD_X;
        if (alineaciones[i] === "centro") tx = x + (ancho - w) / 2;
        else if (alineaciones[i] === "der") tx = x + ancho - PAD_X - w;
        pagina.drawText(linea, {
          x: tx,
          y: y - PAD_Y - fuenteTabla - li * renglon,
          size: fuenteTabla,
          font: fuente,
          color: TINTA,
        });
      });
      x += ancho;
    });
  }

  /** Cabecera de la tabla: th en negrita sobre fondo blanco (la tarjeta es
   *  blanca), con su propio borde. El navegador la repite en cada página
   *  cuando la tabla se parte; aquí se hace lo mismo. */
  function cabecera() {
    const textos = columnas.map((c) => c.etiqueta);
    const alto = altoDeFila(textos, negrita, renglon + PAD_Y * 2);
    pagina.drawLine({
      start: { x: CONTENIDO_X, y },
      end: { x: CONTENIDO_X + CONTENIDO_ANCHO, y },
      thickness: BORDE_TABLA,
      color: TINTA,
    });
    bordesFila(alto);
    textoFila(textos, negrita);
    y -= alto;
  }

  asegurar(renglon + PAD_Y * 2 + ALTO_VACIA);
  cabecera();
  for (const textos of filas) {
    const alto = altoDeFila(textos, normal, renglon + PAD_Y * 2);
    // Si no cabe, página nueva y se vuelve a poner la cabecera.
    if (y - alto < PISO) {
      nuevaPagina();
      cabecera();
    }
    bordesFila(alto);
    textoFila(textos, normal);
    y -= alto;
  }
  // Relleno de la hoja (filas vacías, como en el formato físico) SOLO si
  // caben de verdad: se reserva primero el espacio de observaciones y firmas,
  // así una hoja corta queda completa en UNA página en vez de partirse.
  for (let i = filas.length; i < 4 && y - ALTO_VACIA - reservaFinal >= PISO; i++) {
    bordesFila(ALTO_VACIA);
    textoFila(ids.map(() => ""), normal);
    y -= ALTO_VACIA;
  }
  y -= 12;

  /* ---------------------------------------------------------------- *
   *  Observaciones: recuadro con lo que escribió el solicitante.
   * ---------------------------------------------------------------- */
  asegurar(altoObs + 12);
  pagina.drawRectangle({
    x: CONTENIDO_X,
    y: y - altoObs,
    width: CONTENIDO_ANCHO,
    height: altoObs,
    borderColor: TINTA,
    borderWidth: 0.7,
  });
  pagina.drawText(seguro("Observaciones:"), {
    x: CONTENIDO_X + 10,
    y: y - 16,
    size: 9,
    font: negrita,
    color: TINTA,
  });
  let obs = y - 32;
  for (const linea of lineasObs) {
    pagina.drawText(seguro(linea), { x: CONTENIDO_X + 10, y: obs, size: 9.5, font: normal, color: TINTA });
    obs -= 12;
  }
  y -= altoObs + 12;

  /* ---------------------------------------------------------------- *
   *  Firmas. Dos recuadros arriba (solicitante y quien resolvió) y uno
   *  a todo el ancho abajo (quien recibió el material).
   * ---------------------------------------------------------------- */

  asegurar(altoArriba + altoAbajo + 8);

  const mitad = CONTENIDO_ANCHO / 2;

  function recuadro(x: number, yTop: number, ancho: number, alto: number, borderWidth = 0.7) {
    pagina.drawRectangle({
      x,
      y: yTop - alto,
      width: ancho,
      height: alto,
      borderColor: TINTA,
      borderWidth: borderWidth,
    });
  }

  const top1 = y;
  // Recuadro de arriba, partido en dos mitades con su raya al medio.
  recuadro(CONTENIDO_X, top1, CONTENIDO_ANCHO, altoArriba);
  pagina.drawLine({
    start: { x: CONTENIDO_X + mitad, y: top1 },
    end: { x: CONTENIDO_X + mitad, y: top1 - altoArriba },
    thickness: 0.7,
    color: TINTA,
  });

  /** Renglón "Etiqueta: valor" con la etiqueta en negrita. `x` es el inicio
   *  del renglón; el valor va pegado a la etiqueta. */
  function renglonFirma(x: number, yBase: number, etiqueta: string, valor: string) {
    const e = seguro(etiqueta);
    const we = negrita.widthOfTextAtSize(e, 10);
    pagina.drawText(e, { x, y: yBase, size: 10, font: negrita, color: TINTA });
    pagina.drawText(seguro(valor), { x: x + we + 4, y: yBase, size: 10, font: normal, color: TINTA });
  }

  // Columna izquierda: solicitante.
  const xIzq = CONTENIDO_X + 10;
  pagina.drawText(seguro("Solicitado por:"), {
    x: xIzq,
    y: top1 - 20,
    size: 10,
    font: negrita,
    color: TINTA,
  });
  renglonFirma(xIzq, top1 - 40, "Nombre:", datos.solicitadoPor.nombre);
  renglonFirma(xIzq, top1 - 58, "Fecha de solicitud:", datos.solicitadoPor.fecha);

  // Columna derecha: quien autorizó (o rechazó) la requisición.
  const xDer = CONTENIDO_X + mitad + 10;
  const etqResolucion = datos.esRechazada ? "Rechazado por:" : "Aprobado por:";
  const etqFecha = datos.esRechazada ? "Fecha de rechazo:" : "Fecha de aprobación:";
  pagina.drawText(seguro(etqResolucion), {
    x: xDer,
    y: top1 - 20,
    size: 10,
    font: negrita,
    color: TINTA,
  });
  renglonFirma(xDer, top1 - 40, "Nombre:", datos.aprobadoPor.nombre);
  renglonFirma(xDer, top1 - 58, etqFecha, datos.aprobadoPor.fecha);

  // Recuadro de abajo: a todo el ancho y con los renglones centrados.
  // borderWidth: 0 para que no tenga línea visible (PDF de exportación limpio).
  const top2 = top1 - altoArriba;
  recuadro(CONTENIDO_X, top2, CONTENIDO_ANCHO, altoAbajo, 0);
  const xCentro = CONTENIDO_X + mitad; // centro exacto del recuadro

  /** Igual que renglonFirma, pero centrando el par etiqueta+valor. */
  function renglonCentrado(yBase: number, etiqueta: string, valor: string) {
    const e = seguro(etiqueta);
    const v = seguro(valor);
    const ancho = negrita.widthOfTextAtSize(e, 10) + 4 + normal.widthOfTextAtSize(v, 10);
    const inicio = xCentro - ancho / 2;
    pagina.drawText(e, { x: inicio, y: yBase, size: 10, font: negrita, color: TINTA });
    pagina.drawText(v, { x: inicio + negrita.widthOfTextAtSize(e, 10) + 4, y: yBase, size: 10, font: normal, color: TINTA });
  }
  const etqRecibido = seguro("Recibido por:");
  pagina.drawText(etqRecibido, {
    x: xCentro - negrita.widthOfTextAtSize(etqRecibido, 10) / 2,
    y: top2 - 20,
    size: 10,
    font: negrita,
    color: TINTA,
  });
  renglonCentrado(top2 - 40, "Nombre:", datos.recibidoPor.nombre);
  renglonCentrado(top2 - 58, "Fecha de entrega:", datos.recibidoPor.fecha);

  y = top2 - altoAbajo;

  /* ---------------------------------------------------------------- *
   *  Cierre: el "pie" de la hoja (folio y número de página) y, si la
   *  hoja pasó de una página, el pie con el folio para no perder de vista
   *  de qué requisición es cada hoja.
   * ---------------------------------------------------------------- */
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const abajo = MARGEN;
    if (paginas.length > 1) {
      const texto = `${seguro(datos.folio)} · Página ${i + 1} de ${paginas.length}`;
      const w = normal.widthOfTextAtSize(texto, 8);
      p.drawText(texto, {
        x: (ANCHO_PAGINA - w) / 2,
        y: 18,
        size: 8,
        font: normal,
        color: TINTA2,
      });
    }
  });

  return pdf.save();
}
