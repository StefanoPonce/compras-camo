// Fechas y horas del sistema — siempre en la hora de Honduras.
//
// El servidor y cada computadora pueden tener una zona horaria distinta
// (una PC en UTC, otra en hora local, un servidor en el extranjero). Si se
// usa `toLocaleString` sin `timeZone`, la misma marca de tiempo se ve con
// horas diferentes en cada máquina. Por eso todo lo que se muestra al
// usuario se formatea aquí, fijando `America/Tegucigalpa` (UTC-6, sin
// horario de verano).

export const ZONA_HN = "America/Tegucigalpa";

const OPCIONES_FECHA_HORA: Intl.DateTimeFormatOptions = {
  timeZone: ZONA_HN,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

/** "02/12/2026, 01:03 p. m." — fecha y hora en hora de Honduras. */
export function fechaHoraHN(valor: Date | string | number): string {
  return new Date(valor).toLocaleString("es-HN", OPCIONES_FECHA_HORA);
}

/** Solo la fecha, en hora de Honduras. `estilo` permite el formato corto
 *  ("02 dic 2026") o largo ("02 de diciembre de 2026"). */
export function fechaHN(
  valor: Date | string | number,
  estilo: "corto" | "largo" = "corto",
): string {
  return new Date(valor).toLocaleDateString("es-HN", {
    timeZone: ZONA_HN,
    day: "2-digit",
    month: estilo === "largo" ? "long" : "short",
    year: "numeric",
  });
}
