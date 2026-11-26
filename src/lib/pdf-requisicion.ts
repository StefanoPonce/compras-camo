// PDF de UNA requisición (/ordenes/[id]/requisicion).
//
// Reproduce la HOJA tal como sale con "Imprimir": A4 APAISADO con margen de
// 12mm (lo que fija @page en globals.css), la tarjeta de 768px centrada con
// su borde gris y su relleno de 32px, y la tabla con el mismo aspecto que le
// da el navegador: cabecera en blanco con texto en negrita, letra de 14px,
// relleno de 8x4px y los anchos de columna de la pantalla. Así el archivo
// descargado se ve igual que el papel.
//
// Existe para que el botón "Exportar a PDF" descargue ese mismo documento
// como archivo normal, sin depender del diálogo de impresión del navegador
// ni de que la máquina tenga una impresora "Guardar como PDF".
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib";
import { partir, seguro } from "@/lib/exportar-pdf";

/** Lo que se dibuja de cada renglón: ya traducido a texto (la ruta de
 *  descarga es la que traduce unidad, programa y dependencia, igual que
 *  hace la página, para que las dos digan lo mismo). */
export type ItemRequisicionPdf = {
  descripcion: string;
  categoria: string;
  codigo: string;
  unidad: string;
  cantidad: string;
  programa: string;
  proveedor: string;
};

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
  items: ItemRequisicionPdf[];
};

/* Colores de la interfaz (tailwind.config.ts). */
const TINTA = rgb(0x17 / 255, 0x21 / 255, 0x1e / 255);
const TINTA2 = rgb(0x5a / 255, 0x66 / 255, 0x61 / 255);
/** Borde de .tarjeta tal como lo pinta @media print (color "borde" apagado). */
const BORDE_TARJETA = rgb(0xb8 / 255, 0xc0 / 255, 0xb8 / 255);

/* ------------------------------------------------------------------ *
 *  Geometría de la hoja impresa (globals.css @media print):
 *    @page { size: landscape; margin: 12mm }
 *    main  { margin/padding: 0 }  →  la tarjeta manda.
 * ------------------------------------------------------------------ */
const ANCHO_PAGINA = 841.89; // A4 apaisado
const ALTO_PAGINA = 595.28;
const MARGEN = 34.02; // @page margin: 12mm
const ANCHO_IMP = ANCHO_PAGINA - MARGEN * 2;

// .tarjeta sobre max-w-3xl (768px): borde 1px + padding p-8 (32px).
const TARJETA_ANCHO = 576;
const TARJETA_BORDE = 0.75;
const TARJETA_PAD = 24;
const TARJETA_X = MARGEN + (ANCHO_IMP - TARJETA_ANCHO) / 2;
const TARJETA_TOP = ALTO_PAGINA - MARGEN;
const PISO = MARGEN + TARJETA_BORDE + TARJETA_PAD; // adónde llega el contenido
const CONTENIDO_X = TARJETA_X + TARJETA_BORDE + TARJETA_PAD;
const CONTENIDO_ANCHO = TARJETA_ANCHO - (TARJETA_BORDE + TARJETA_PAD) * 2;
const CENTRO = TARJETA_X + TARJETA_ANCHO / 2;

/* ------------------------------------------------------------------ *
 *  Tabla de materiales: las mismas medidas del navegador (text-sm =
 *  14px → 10.5pt, line-height 20px → 15pt, px-2 py-1 → 6x3pt, borde
 *  1px → 0.75pt). Los anchos son los de la pantalla; los que se dan por
 *  ancho fijo en la página (w-10, w-28, w-24, w-24, w-20) van tal cual y
 *  el resto lo reparte la tabla. Cabecera en BLANCO con texto en
 *  negrita: th sin clase, igual que en pantalla.
 * ------------------------------------------------------------------ */
const COLS: { titulo: string; ancho: number; alinear: "izq" | "centro" }[] = [
  { titulo: "No.", ancho: 30, alinear: "centro" }, // w-10
  { titulo: "Descripción del Artículo", ancho: 74, alinear: "izq" },
  { titulo: "Categoría", ancho: 88, alinear: "izq" }, // w-28
  { titulo: "Código", ancho: 60, alinear: "centro" }, // w-24
  { titulo: "Unidad", ancho: 60, alinear: "centro" }, // w-24
  { titulo: "Cantidad", ancho: 60, alinear: "centro" }, // w-20
  { titulo: "Programa", ancho: 88, alinear: "izq" },
  { titulo: "Proveedor", ancho: 66.5, alinear: "izq" },
];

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
  y -= 24;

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
  y = fila2 - 26;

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
  y -= 10;

  /* ---------------------------------------------------------------- *
   *  Tabla de materiales. Mismas medidas que el navegador; filas
   *  vacías al final para completar la hoja, como en el formato físico.
   * ---------------------------------------------------------------- */
  const filas: string[][] = datos.items.map((it, i) => [
    String(i + 1),
    it.descripcion,
    it.categoria,
    it.codigo,
    it.unidad,
    it.cantidad,
    it.programa,
    it.proveedor,
  ]);
  for (let i = filas.length; i < 4; i++) filas.push(["", "", "", "", "", "", "", ""]);

  const anchos = COLS.map((c) => c.ancho);
  const alineaciones = COLS.map((c) => c.alinear);

  function lineasDe(texto: string, i: number, fuente: PDFFont): string[] {
    return partir(texto, anchos[i] - PAD_X * 2, fuente, FUENTE_TABLA);
  }

  /** Alto de una fila: la que necesitan sus celdas partidas, con un mínimo
   *  para que las vacías se vean como renglones de hoja. */
  function altoDeFila(textos: string[], fuente: PDFFont, minimo: number): number {
    let renglones = 1;
    textos.forEach((t, i) => {
      renglones = Math.max(renglones, lineasDe(t, i, fuente).length);
    });
    return Math.max(minimo, renglones * RENGLON + PAD_Y * 2);
  }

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
        const w = fuente.widthOfTextAtSize(linea, FUENTE_TABLA);
        let tx = x + PAD_X;
        if (alineaciones[i] === "centro") tx = x + (ancho - w) / 2;
        pagina.drawText(linea, {
          x: tx,
          y: y - PAD_Y - FUENTE_TABLA - li * RENGLON,
          size: FUENTE_TABLA,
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
    const textos = COLS.map((c) => c.titulo);
    const alto = altoDeFila(textos, negrita, RENGLON + PAD_Y * 2);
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

  asegurar(RENGLON + PAD_Y * 2 + 4 * ALTO_VACIA);
  cabecera();
  for (const textos of filas) {
    const vacia = textos.every((t) => !t);
    const alto = altoDeFila(textos, normal, vacia ? ALTO_VACIA : RENGLON + PAD_Y * 2);
    // Si no cabe, página nueva y se vuelve a poner la cabecera.
    if (y - alto < PISO) {
      nuevaPagina();
      cabecera();
    }
    bordesFila(alto);
    textoFila(textos, normal);
    y -= alto;
  }
  y -= 16;

  /* ---------------------------------------------------------------- *
   *  Observaciones: recuadro con lo que escribió el solicitante.
   * ---------------------------------------------------------------- */
  const lineasObs = partir(datos.justificacion || "", CONTENIDO_ANCHO - 20, normal, 9.5);
  const altoObs = Math.max(52, 18 + lineasObs.length * 12 + 12);
  asegurar(altoObs + 16);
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
  y -= altoObs + 16;

  /* ---------------------------------------------------------------- *
   *  Firmas. Dos recuadros arriba (solicitante y quien resolvió) y uno
   *  a todo el ancho abajo (quien recibió el material).
   * ---------------------------------------------------------------- */
  const ALTO_ARRIBA = 78;
  const ALTO_ABAJO = 72;
  asegurar(ALTO_ARRIBA + ALTO_ABAJO + 8);

  const mitad = CONTENIDO_ANCHO / 2;

  function recuadro(x: number, yTop: number, ancho: number, alto: number) {
    pagina.drawRectangle({
      x,
      y: yTop - alto,
      width: ancho,
      height: alto,
      borderColor: TINTA,
      borderWidth: 0.7,
    });
  }

  const top1 = y;
  // Recuadro de arriba, partido en dos mitades con su raya al medio.
  recuadro(CONTENIDO_X, top1, CONTENIDO_ANCHO, ALTO_ARRIBA);
  pagina.drawLine({
    start: { x: CONTENIDO_X + mitad, y: top1 },
    end: { x: CONTENIDO_X + mitad, y: top1 - ALTO_ARRIBA },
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
  const top2 = top1 - ALTO_ARRIBA;
  recuadro(CONTENIDO_X, top2, CONTENIDO_ANCHO, ALTO_ABAJO);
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

  y = top2 - ALTO_ABAJO;

  /* ---------------------------------------------------------------- *
   *  Cierre: el borde de la tarjeta (se fragmenta página por página,
   *  igual que en papel) y, si la hoja pasó de una página, el pie con
   *  el folio para no perder de vista de qué requisición es cada hoja.
   * ---------------------------------------------------------------- */
  const bordeInferior = y - TARJETA_PAD - TARJETA_BORDE;
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const abajo = i === paginas.length - 1 ? bordeInferior : MARGEN;
    p.drawLine({ start: { x: TARJETA_X, y: TARJETA_TOP }, end: { x: TARJETA_X, y: abajo }, thickness: TARJETA_BORDE, color: BORDE_TARJETA });
    p.drawLine({ start: { x: TARJETA_X + TARJETA_ANCHO, y: TARJETA_TOP }, end: { x: TARJETA_X + TARJETA_ANCHO, y: abajo }, thickness: TARJETA_BORDE, color: BORDE_TARJETA });
    if (i === 0) {
      p.drawLine({ start: { x: TARJETA_X, y: TARJETA_TOP }, end: { x: TARJETA_X + TARJETA_ANCHO, y: TARJETA_TOP }, thickness: TARJETA_BORDE, color: BORDE_TARJETA });
    }
    if (i === paginas.length - 1) {
      p.drawLine({ start: { x: TARJETA_X, y: bordeInferior }, end: { x: TARJETA_X + TARJETA_ANCHO, y: bordeInferior }, thickness: TARJETA_BORDE, color: BORDE_TARJETA });
    }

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
