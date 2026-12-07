"use client";

// Hoja de la requisición (/ordenes/[id]/requisicion): encabezado, tabla de
// materiales, observaciones y firmas.
//
// Es un componente del navegador porque dos cosas son configurables y el
// usuario las elige acá mismo:
//
//   1. Las columnas de la tabla: QUÉ columnas se muestran y EN QUÉ ORDEN.
//   2. La ORIENTACIÓN de la hoja: horizontal (A4 apaisado) o vertical (A4).
//
// Arriba de la hoja (y solo en pantalla) está el panel donde se hacen las dos
// cosas. Ambas elecciones se guardan en el navegador, así que vale para las
// siguientes hojas, y viajan al PDF del servidor en la URL (?columnas= y
// ?orientacion=) para que el archivo salga igual que lo que se ve. La
// orientación también se manda al navegador con un <style> inyectado que
// pisa el @page de globals.css, de modo que "Imprimir" salga en el papel que
// corresponde (ver src/lib/orientacion-hoja.ts).
//
// Los datos llegan YA traducidos y formateados desde la página (fechas,
// dependencia, estado de cada renglón), porque son de servidor: aquí solo se
// pinta y se decide el orden.
import { useEffect, useState } from "react";
import Link from "next/link";
import BotonExportarPdf from "../../../boton-exportar-pdf";
import BotonPdf from "../../../boton-pdf";
import ImagenLogo from "./imagen-logo";
import {
  COLUMNAS_POR_OMISION,
  definicionDe,
  normalizarEstadoColumnas,
  valorDeColumna,
  type ColumnaRequisicion,
  type EstadoColumna,
  type RenglonHoja,
} from "@/lib/columnas-requisicion";
import {
  CLAVE_ORIENTACION,
  ETIQUETAS_ORIENTACION,
  orientacionDe,
  type Orientacion,
} from "@/lib/orientacion-hoja";

/** Dónde se guarda la elección del usuario, en el navegador. */
const CLAVE_COLUMNAS = "compras:columnas-requisicion";

/** Id del <style> que esta hoja mete en el <head> para mandar el @page. */
const ID_ESTILO_PAGINA = "pagina-requisicion";

const ALINEACION = { izq: "text-left", centro: "text-center", der: "text-right" } as const;

export type DatosHoja = {
  id: number;
  folio: string;
  /** "19 de noviembre de 2026" — ya formateada. */
  fecha: string;
  area: string;
  dependencia: string;
  justificacion: string;
  esRechazada: boolean;
  solicitadoPor: { nombre: string; fecha: string };
  aprobadoPor: { nombre: string; fecha: string };
  /** El recuadro "Recibido por" solo se pinta si hay algo que decir. */
  recibidoPor: { mostrar: boolean; nombre: string; fecha: string };
  items: RenglonHoja[];
};

/** Copia del formato completo, para no arrastrar referencias al arreglo
 *  compartido de módulos (se guarda y se compara en el estado). */
function formatoCompleto(): EstadoColumna[] {
  return COLUMNAS_POR_OMISION.map((c) => ({ ...c }));
}

export default function HojaRequisicion({ datos }: { datos: DatosHoja }) {
  // La lista ES el orden: recorre el arreglo y pinta solo las marcadas.
  const [columnas, setColumnas] = useState<EstadoColumna[]>(formatoCompleto);

  // Orientación de la hoja: por omisión la de siempre (horizontal). Se lee de
  // lo guardado después de montar, por el mismo motivo de arriba.
  const [orientacion, setOrientacion] = useState<Orientacion>("horizontal");

  // --- NUEVO: sincronización forzada con localStorage ---
  // Cada vez que la orientacion cambia de estado, este efecto se ejecuta
  // y lee qué valor tiene localStorage. Si el navegador tiene un valor
  // distinto (por ejemplo, por otra hoja abierta o recarga), lo actualiza.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CLAVE_ORIENTACION);
      const storedOrientacion = orientacionDe(stored);
      if (storedOrientacion && storedOrientacion !== orientacion) {
        setOrientacion(storedOrientacion);
      }
    } catch {
      // Sin localStorage: la elección vive solo en este componente.
    }
  }, [orientacion]);

  // Lo que el usuario eligió en hojas anteriores. Se lee después de montar
  // (no en el primer render) para que el servidor y el navegador pinten lo
  // mismo y no haya diferencia de hidratación.
  useEffect(() => {
    try {
      const bruto = window.localStorage.getItem(CLAVE_COLUMNAS);
      if (bruto) setColumnas(normalizarEstadoColumnas(JSON.parse(bruto)));
      setOrientacion(orientacionDe(window.localStorage.getItem(CLAVE_ORIENTACION)));
    } catch {
      // Sin guardado o con un JSON viejo: se queda con el formato completo.
    }
  }, []);

  function cambiarOrientacion(sig: Orientacion) {
    setOrientacion(sig);
    try {
      window.localStorage.setItem(CLAVE_ORIENTACION, sig);
    } catch {
      // Sin localStorage (modo privado): la elección vive solo en esta hoja.
    }
  }

  function actualizar(sig: EstadoColumna[]) {
    setColumnas(sig);
    try {
      window.localStorage.setItem(CLAVE_COLUMNAS, JSON.stringify(sig));
    } catch {
      // Sin localStorage (modo privado): la elección vive solo en esta hoja.
    }
  }

  /** Marca o desmarca una columna. No deja la hoja sin columnas: la última
   *  marcada no se puede quitar, porque la tabla quedaría vacía. */
  function alternar(id: ColumnaRequisicion) {
    const actual = columnas.find((c) => c.id === id);
    const marcadas = columnas.filter((c) => c.visible).length;
    if (actual?.visible && marcadas <= 1) return;
    actualizar(columnas.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)));
  }

  /** Mueve una columna una posición arriba o abajo (el arreglo es el orden). */
  function mover(id: ColumnaRequisicion, delta: number) {
    const i = columnas.findIndex((c) => c.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= columnas.length) return;
    const sig = [...columnas];
    [sig[i], sig[j]] = [sig[j], sig[i]];
    actualizar(sig);
  }

  function restablecer() {
    actualizar(formatoCompleto());
  }

  const visibles = columnas.filter((c) => c.visible);
  const visiblesIds = visibles.map((c) => c.id).join(",");
  const hrefPdf =
    `/ordenes/${datos.id}/requisicion/exportar-pdf` +
    `?columnas=${encodeURIComponent(visiblesIds)}` +
    `&orientacion=${orientacion}`;

  return (
    <>
      {/* Los botones de esta fila no se imprimen: en papel solo va la hoja.
          "Exportar a PDF" baja el archivo armado en el servidor con las
          mismas columnas elegidas acá; "Imprimir" abre el diálogo del
          navegador sobre lo que se ve en pantalla. */}
      <div className="flex items-center justify-between gap-2 flex-wrap mb-4 no-imprimir">
        <Link href={`/ordenes/${datos.id}`} className="btn-secundario">
          Regresar
        </Link>
        <div className="flex gap-2 flex-wrap">
          <BotonExportarPdf href={hrefPdf} />
          <BotonPdf texto="Imprimir" />
        </div>
      </div>

      {/* Elegir la orientación de la hoja. Solo en pantalla; manda el @page
          (el <style> que se inyecta en el head) y el ?orientacion= del PDF,
          así que lo que se elige acá es lo que sale en papel y en archivo. */}
      <fieldset className="no-imprimir border border-borde rounded-lg p-3.5 bg-superficie2 mb-4">
        <legend className="px-1 font-medium text-sm">Orientación de la hoja</legend>
        <p className="text-xs text-tinta2 mt-1 mb-3">
          Elige si la hoja sale apaisada (horizontal) o de pie (vertical). La impresión y el PDF
          salen en esta misma orientación.
        </p>
        <div className="flex flex-wrap gap-2">
          {(["horizontal", "vertical"] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => cambiarOrientacion(o)}
              aria-pressed={orientacion === o}
              className={
                "px-3 py-1.5 rounded-lg border text-sm " +
                (orientacion === o
                  ? "border-verde bg-verdeclaro text-verde font-medium"
                  : "border-borde bg-superficie text-tinta2 hover:bg-superficie2")
              }
            >
              {o === "horizontal" ? "▭ " : "▯ "}
              {ETIQUETAS_ORIENTACION[o]}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Elegir columnas y orden. Solo en pantalla: .no-imprimir lo manda a
          esconder el CSS de impresión de globals.css. */}
      <fieldset className="no-imprimir border border-borde rounded-lg p-3.5 bg-superficie2 mb-4">
        <legend className="px-1 font-medium text-sm">Columnas de la hoja</legend>
        <p className="text-xs text-tinta2 mt-1 mb-3">
          Marca las columnas que quieres ver y ordénalas con las flechas. La impresión y el PDF
          salen con esta misma selección.
        </p>
        <div className="flex flex-wrap gap-2">
          {columnas.map((c, i) => {
            const def = definicionDe(c.id);
            return (
              <div
                key={c.id}
                className={
                  "flex items-center gap-1 rounded-lg border px-2 py-1.5 " +
                  (c.visible ? "border-borde bg-superficie" : "border-borde bg-superficie2 opacity-60")
                }
              >
                <button
                  type="button"
                  onClick={() => mover(c.id, -1)}
                  disabled={i === 0}
                  aria-label={"Subir " + def.etiqueta}
                  className="h-6 w-6 shrink-0 rounded border border-borde text-[11px] leading-none text-tinta2 hover:bg-superficie2 disabled:opacity-35"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => mover(c.id, 1)}
                  disabled={i === columnas.length - 1}
                  aria-label={"Bajar " + def.etiqueta}
                  className="h-6 w-6 shrink-0 rounded border border-borde text-[11px] leading-none text-tinta2 hover:bg-superficie2 disabled:opacity-35"
                >
                  ▼
                </button>
                <label className="flex items-center gap-1.5 text-sm cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={c.visible}
                    onChange={() => alternar(c.id)}
                    className="accent-verde"
                  />
                  {def.etiqueta}
                </label>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={restablecer} className="btn-secundario btn-chico mt-3">
          Restablecer columnas
        </button>
      </fieldset>

      {/* A partir de aquí, todo está pensado para verse igual en pantalla
          y al imprimir — imita la hoja física de requisición. La tarjeta le
          da el fondo blanco de hoja; la clase hoja-* decide el ancho según la
          orientación (centrada en las dos). */}
      <div
        className={
          "tarjeta p-8 " + (orientacion === "vertical" ? "hoja-vertical" : "hoja-horizontal")
        }
      >
        <div className="text-center mb-6">
          <ImagenLogo />
          <h1 className="font-sora text-xl font-semibold">Fundación CAMO - Honduras</h1>
          <p className="text-sm font-medium mt-3">Requisición de Productos y Materiales</p>
          <p className="text-sm mt-2">Área de: <span className="font-medium">{datos.area || "—"}</span></p>
        </div>

        <table className="w-full text-sm mb-5">
          <tbody>
            <tr>
              <td className="py-1 pr-2 font-medium whitespace-nowrap">Dependencia:</td>
              <td className="py-1 border-b border-tinta">{datos.dependencia}</td>
              <td className="py-1 pl-4 pr-2 font-medium whitespace-nowrap">Fecha:</td>
              <td className="py-1 border-b border-tinta">{datos.fecha}</td>
            </tr>
            <tr>
              <td className="py-1 pr-2 font-medium whitespace-nowrap">Folio:</td>
              <td className="py-1 border-b border-tinta font-mono">{datos.folio}</td>
            </tr>
          </tbody>
        </table>

        <p className="text-sm mb-2">Lista de productos, materiales, suministros, equipo médico, útiles de oficina u otros solicitados:</p>

        <table className="tabla-hoja w-full text-sm border border-tinta mb-4">
          <thead>
            <tr>
              {visibles.map((c) => {
                const def = definicionDe(c.id);
                return (
                  <th
                    key={c.id}
                    className={"border border-tinta px-2 py-1 " + def.ancho + " " + ALINEACION[def.alineacion]}
                  >
                    {def.etiqueta}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {datos.items.map((r, i) => (
              <tr key={i}>
                {visibles.map((c) => {
                  const def = definicionDe(c.id);
                  return (
                    <td
                      key={c.id}
                      className={"border border-tinta px-2 py-1 " + ALINEACION[def.alineacion] + " " + def.clase}
                    >
                      {valorDeColumna(c.id, r)}
                    </td>
                  );
                })}
              </tr>
            ))}
            {/* filas vacías para completar la hoja, como en el formato físico */}
            {Array.from({ length: Math.max(0, 4 - datos.items.length) }).map((_, i) => (
              <tr key={"vacia" + i}>
                {visibles.map((c) => (
                  <td key={c.id} className="border border-tinta px-2 py-3">&nbsp;</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border border-tinta p-2.5 mb-8 min-h-[52px]">
          <p className="text-xs font-medium mb-1">Observaciones:</p>
          <p className="text-sm">{datos.justificacion}</p>
        </div>

        <div className="grid grid-cols-2 border border-tinta text-sm">
          <div className="border-r border-b border-tinta p-2.5">
            <p>Solicitado por:</p>
            <p className="mt-3">Nombre: <span className="font-medium">{datos.solicitadoPor.nombre}</span></p>
            <p className="mt-3">Fecha de solicitud: <span className="font-medium">{datos.solicitadoPor.fecha}</span></p>
          </div>
          <div className="border-b border-tinta p-2.5">
            <p>{datos.esRechazada ? "Rechazado por:" : "Aprobado por:"}</p>
            <p className="mt-3">Nombre: <span className="font-medium">{datos.aprobadoPor.nombre}</span></p>
            <p className="mt-3">
              {datos.esRechazada ? "Fecha de rechazo: " : "Fecha de aprobación: "}
              <span className="font-medium">{datos.aprobadoPor.fecha}</span>
            </p>
          </div>
          {datos.recibidoPor.mostrar && (
            <div className="col-span-2 p-2.5 text-center">
              <p>Recibido por:</p>
              <p className="mt-3">Nombre: <span className="font-medium">{datos.recibidoPor.nombre}</span></p>
              <p className="mt-3">Fecha de entrega: <span className="font-medium">{datos.recibidoPor.fecha}</span></p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}