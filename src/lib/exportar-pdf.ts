import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

/**
 * Exportación a PDF de los listados (Proveedores, Materiales…).
 *
 * A diferencia del botón de imprimir —que depende del diálogo del navegador y
 * de que el equipo tenga una impresora "Guardar como PDF"— aquí se arma el
 * archivo en el servidor y llega a la carpeta de descargas como cualquier
 * archivo: logo de CAMO en la primera página, título, encabezado verde
 * de tabla, filas alternas, colores de estado y paginación con el encabezado
 * repetido en cada página.
 *
 * Hoja: A4 apaisado, como las hojas de Excel del mismo listado.
 */

export type ValorPdf = string | number | null | undefined;

export type ColumnaPdf = {
  titulo: string;
  /** Peso relativo del ancho: las columnas se reparten el ancho de la hoja en proporción. */
  peso: number;
  alinear?: "izq" | "der" | "centro";
};

/** Estilo puntual de una celda (Activo/Inactivo, faltantes en rojo…). */
export type EstiloPdf = { fondo?: string; texto?: string; negrita?: boolean };

export type ListadoPdf = {
  titulo: string;
  /** Línea bajo el título: de qué se trata el listado y cuándo se generó. */
  subtitulo: string;
  /** Nombre de la primera tabla cuando es distinto del título del documento:
   *  el título va arriba (el reporte) y el de la tabla, debajo. Sin este
   *  campo, el título cumple las dos cosas (listados de una sola tabla). */
  tituloPrimeraTabla?: string;
  columnas: ColumnaPdf[];
  filas: ValorPdf[][];
  /** Se le pasa la fila, la columna y el valor ya convertido a texto. */
  celda?: (fila: number, columna: number, valor: string) => EstiloPdf | undefined;
  /** Línea que cierra la tabla (el total), dibujada justo debajo de ella. */
  nota?: string;
  /** Pie de página (el total, por ejemplo). */
  pie?: string;
  /** Tablas que siguen a la primera, cada una con su título: los reportes
   *  tienen dos (por material y por categoría, por estado y por proveedor) y
   *  van en el mismo PDF, una debajo de la otra. */
  secciones?: SeccionPdf[];
};

/** Una tabla más dentro del mismo PDF. Mismos campos que la primera, pero con
 *  su propio título y su propia línea de total (`nota`). */
export type SeccionPdf = {
  titulo: string;
  columnas: ColumnaPdf[];
  filas: ValorPdf[][];
  celda?: (fila: number, columna: number, valor: string) => EstiloPdf | undefined;
  nota?: string;
};

/* Colores de la interfaz (tailwind.config.ts). */
const VERDE = rgb(0x12 / 255, 0x56 / 255, 0x4a / 255);
const TINTA = rgb(0x17 / 255, 0x21 / 255, 0x1e / 255);
const TINTA2 = rgb(0x5a / 255, 0x66 / 255, 0x61 / 255);
const BORDE = rgb(0xd3 / 255, 0xda / 255, 0xcf / 255);
const SUPERFICIE2 = rgb(0xf7 / 255, 0xf9 / 255, 0xf6 / 255);

/** "#E2EDE9" → rgb() de pdf-lib. */
function color(hex: string) {
  const h = hex.replace("#", "");
  return rgb(
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255
  );
}

/**
 * Las fuentes estándar del PDF solo entienden el alfabeto latino y unos pocos
 * signos tipográficos. Lo que no entre se sustituye para que la generación no
 * falle a mitad de una descarga.
 */
export function seguro(texto: string): string {
  const mapa: Record<string, string> = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201C": '"',
    "\u201D": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u2011": "-",
    "\u2022": "*",
    "\u2026": "...",
    "\u00A0": " ",
  };
  return String(texto)
    .replace(/[\u2018\u2019\u201C\u201D\u2013\u2014\u2011\u2022\u2026\u00A0]/g, (c) => mapa[c] ?? "")
    .replace(/[^\u0020-\u007E\u00A0-\u00FF\u000A\u000D]/g, "?");
}

/**
 * Logo de cabecera (public/logo-camo.png), listo para dibujar.
 *
 * Devuelve null si el archivo no está o no se puede leer: en ese caso el
 * listado se arma igual, sin el logo. Un reporte no puede fallar por una
 * imagen.
 */
async function cargarLogo(pdf: PDFDocument): Promise<{ imagen: PDFImage; proporcion: number } | null> {
  try {
    const bytes = await readFile(join(process.cwd(), "public", "logo-camo.png"));
    const imagen = await pdf.embedPng(bytes);
    return { imagen, proporcion: imagen.height / imagen.width };
  } catch (e) {
    console.warn("crearListadoPdf: no se pudo cargar public/logo-camo.png", e);
    return null;
  }
}

/** Parte un texto en renglones que caben en el ancho dado. */
export function partir(texto: string, ancho: number, fuente: PDFFont, tamano: number): string[] {
  const salida: string[] = [];

  function trocear(palabra: string): string[] {
    const trozos: string[] = [];
    let resto = palabra;
    while (resto) {
      let corte = 0;
      while (corte < resto.length && fuente.widthOfTextAtSize(resto.slice(0, corte + 1), tamano) <= ancho) corte++;
      if (corte === 0) corte = 1; // al menos un carácter para no trabarse
      trozos.push(resto.slice(0, corte));
      resto = resto.slice(corte);
    }
    return trozos;
  }

  for (const parrafo of seguro(texto).split("\n")) {
    const palabras = parrafo.split(/\s+/).filter(Boolean);
    if (!palabras.length) {
      salida.push("");
      continue;
    }
    let linea = "";
    for (const palabra of palabras) {
      const candidata = linea ? `${linea} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(candidata, tamano) <= ancho) {
        linea = candidata;
        continue;
      }
      if (linea) {
        salida.push(linea);
        linea = "";
      }
      if (fuente.widthOfTextAtSize(palabra, tamano) <= ancho) {
        linea = palabra;
        continue;
      }
      const trozos = trocear(palabra);
      salida.push(...trozos.slice(0, -1));
      linea = trozos[trozos.length - 1];
    }
    salida.push(linea);
  }

  return salida.length ? salida : [""];
}

export async function crearListadoPdf(datos: ListadoPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(datos.titulo);
  pdf.setAuthor("Fundación CAMO");
  pdf.setCreator("Sistema de compras · Fundación CAMO");
  pdf.setCreationDate(new Date());

  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Logo de la primera página (ver cargarLogo).
  const logo = await cargarLogo(pdf);

  const ANCHO = 841.89; // A4 apaisado
  const ALTO = 595.28;
  const MARGEN = 32;
  const ANCHO_UTIL = ANCHO - MARGEN * 2;

  const TAM = 8.4;
  const RENGLON = TAM * 1.35;
  const PAD_X = 5;
  const PAD_Y = 4.5;
  const ALTO_CABECERA_TABLA = 19;
  const ALTO_PIE = 30; // hueco reservado abajo para el pie con el número de página

  /** Anchos de cada columna: se reparten el ancho de la hoja en proporción a su peso. */
  function anchosDe(columnas: ColumnaPdf[]) {
    const total = columnas.reduce((s, c) => s + c.peso, 0) || 1;
    return columnas.map((c) => (ANCHO_UTIL * c.peso) / total);
  }

  /** Tablas del documento: la primera —con el título y el subtítulo del
   *  listado— y, cuando las hay, las secciones que le siguen. */
  const tablas: SeccionPdf[] = [
    {
      titulo: datos.tituloPrimeraTabla ?? datos.titulo,
      columnas: datos.columnas,
      filas: datos.filas,
      celda: datos.celda,
      nota: datos.nota,
    },
    ...(datos.secciones || []),
  ];

  let pagina = pdf.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;
  /** El logo de CAMO se pega una sola vez: en la primera página, centrado. */
  let logoColocado = false;

  /** Encabezado de la página: logo (solo la primera vez), título y línea
   *  verde. En las páginas siguientes el título sale como "continuación". */
  function encabezado(p: PDFPage, desde: number, tabla: SeccionPdf, continuacion: boolean, principal: boolean): number {
    let arriba = desde;

    if (!logoColocado && logo) {
      logoColocado = true;
      // Logo centrado, un poco más grande para que se vea bien en el PDF.
      const anchoLogo = 180;
      const altoLogo = logo.proporcion * anchoLogo;
      const xLogo = MARGEN + (ANCHO_UTIL - anchoLogo) / 2;
      p.drawImage(logo.imagen, { x: xLogo, y: arriba - altoLogo, width: anchoLogo, height: altoLogo });
      arriba -= altoLogo + 16;
    }

    if (principal && !continuacion) {
      // Título del documento y, debajo, de qué se trata y con qué filtros.
      arriba -= 15;
      p.drawText(seguro(datos.titulo), { x: MARGEN, y: arriba, size: 15, font: negrita, color: VERDE });
      arriba -= 15;
      p.drawText(seguro(datos.subtitulo), { x: MARGEN, y: arriba, size: 9.5, font: normal, color: TINTA2 });
      // Si el nombre de la primera tabla es distinto del título, va aparte.
      if (datos.tituloPrimeraTabla) {
        arriba -= 25;
        p.drawText(seguro(tabla.titulo), { x: MARGEN, y: arriba, size: 13, font: negrita, color: VERDE });
      }
    } else {
      const titulo = continuacion ? `${tabla.titulo} (continuación)` : tabla.titulo;
      const tamanoTitulo = continuacion ? 11 : 13;
      arriba -= tamanoTitulo;
      p.drawText(seguro(titulo), { x: MARGEN, y: arriba, size: tamanoTitulo, font: negrita, color: VERDE });
    }

    arriba -= 9;
    p.drawLine({ start: { x: MARGEN, y: arriba }, end: { x: ANCHO - MARGEN, y: arriba }, thickness: 1.2, color: VERDE });
    return arriba - 8;
  }

  /** Encabezado verde de la tabla. Devuelve el y en el que empiezan las filas. */
  function cabeceraTabla(p: PDFPage, desde: number, columnas: ColumnaPdf[], anchos: number[]): number {
    p.drawRectangle({ x: MARGEN, y: desde - ALTO_CABECERA_TABLA, width: ANCHO_UTIL, height: ALTO_CABECERA_TABLA, color: VERDE });
    let x = MARGEN;
    columnas.forEach((col, i) => {
      const alineacion = col.alinear || "izq";
      const lineas = partir(col.titulo, anchos[i] - PAD_X * 2, negrita, 8.2);
      lineas.slice(0, 2).forEach((linea, li) => {
        const anchoTexto = negrita.widthOfTextAtSize(linea, 8.2);
        let tx = x + PAD_X;
        if (alineacion === "der") tx = x + anchos[i] - PAD_X - anchoTexto;
        if (alineacion === "centro") tx = x + (anchos[i] - anchoTexto) / 2;
        p.drawText(linea, { x: tx, y: desde - 13 - li * 9.5, size: 8.2, font: negrita, color: rgb(1, 1, 1) });
      });
      x += anchos[i];
    });
    return desde - ALTO_CABECERA_TABLA;
  }

  // Lo que necesita una sección que arranca en la página actual: su título, la
  // cabecera verde de la tabla y un par de filas. Si no cabe, se abre página.
  const ESPACIO_SECCION = 75;

  tablas.forEach((tabla, indice) => {
    const principal = indice === 0;
    const columnas = tabla.columnas;
    const anchos = anchosDe(columnas);

    if (principal) {
      // La primera tabla ya tiene su página abierta.
      y = encabezado(pagina, y, tabla, false, true);
    } else if (y - ESPACIO_SECCION < MARGEN + ALTO_PIE) {
      pagina = pdf.addPage([ANCHO, ALTO]);
      y = encabezado(pagina, ALTO - MARGEN, tabla, false, false);
    } else {
      y = encabezado(pagina, y, tabla, false, false);
    }
    y = cabeceraTabla(pagina, y, columnas, anchos);

    tabla.filas.forEach((fila, indiceFila) => {
      const textos = fila.map((v) => seguro(String(v ?? "")));
      const celdas = textos.map((texto, i) => partir(texto, anchos[i] - PAD_X * 2, normal, TAM));
      const renglones = celdas.reduce((max, lineas) => Math.max(max, lineas.length), 1);
      const altoFila = renglones * RENGLON + PAD_Y * 2;

      // Si la fila no cabe en el hueco que falta, se abre página nueva y se
      // repite el encabezado de la tabla.
      if (y - altoFila < MARGEN + ALTO_PIE) {
        pagina = pdf.addPage([ANCHO, ALTO]);
        y = cabeceraTabla(pagina, encabezado(pagina, ALTO - MARGEN, tabla, true, principal), columnas, anchos);
      }

      const arriba = y;
      const abajo = y - altoFila;

      if (indiceFila % 2 === 1) {
        pagina.drawRectangle({ x: MARGEN, y: abajo, width: ANCHO_UTIL, height: altoFila, color: SUPERFICIE2 });
      }

      let x = MARGEN;
      celdas.forEach((lineas, i) => {
        const estilo = tabla.celda?.(indiceFila, i, textos[i]);
        if (estilo?.fondo) {
          pagina.drawRectangle({ x, y: abajo, width: anchos[i], height: altoFila, color: color(estilo.fondo) });
        }
        const fuente = estilo?.negrita ? negrita : normal;
        const tono = estilo?.texto ? color(estilo.texto) : TINTA;
        const alineacion = columnas[i].alinear || "izq";
        lineas.forEach((linea, li) => {
          const anchoTexto = fuente.widthOfTextAtSize(linea, TAM);
          let tx = x + PAD_X;
          if (alineacion === "der") tx = x + anchos[i] - PAD_X - anchoTexto;
          if (alineacion === "centro") tx = x + (anchos[i] - anchoTexto) / 2;
          pagina.drawText(linea, {
            x: tx,
            y: arriba - PAD_Y - TAM - li * RENGLON,
            size: TAM,
            font: fuente,
            color: tono,
          });
        });
        x += anchos[i];
      });

      pagina.drawLine({ start: { x: MARGEN, y: abajo }, end: { x: ANCHO - MARGEN, y: abajo }, thickness: 0.5, color: BORDE });
      y = abajo;
    });

    if (!tabla.filas.length) {
      pagina.drawText("No hay registros para mostrar.", {
        x: MARGEN,
        y: y - 14,
        size: 10,
        font: normal,
        color: TINTA2,
      });
      y -= 26;
    }

    // El total de la tabla, justo debajo de su última fila.
    if (tabla.nota) {
      y -= 15;
      pagina.drawText(seguro(tabla.nota), { x: MARGEN, y, size: 9, font: negrita, color: TINTA2 });
      y -= 10;
    }
  });

  // Pie de todas las páginas: total a la izquierda y número de página a la derecha.
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    p.drawLine({
      start: { x: MARGEN, y: MARGEN - 4 },
      end: { x: ANCHO - MARGEN, y: MARGEN - 4 },
      thickness: 0.5,
      color: BORDE,
    });
    const base = MARGEN - 14;
    if (datos.pie) p.drawText(seguro(datos.pie), { x: MARGEN, y: base, size: 8, font: normal, color: TINTA2 });
    const numero = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(numero, {
      x: ANCHO - MARGEN - normal.widthOfTextAtSize(numero, 8),
      y: base,
      size: 8,
      font: normal,
      color: TINTA2,
    });
  });

  return pdf.save();
}
