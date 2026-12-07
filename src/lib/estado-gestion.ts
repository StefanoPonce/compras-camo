// Estados de compra de un material dentro de una requisición.
//
// El estado vive en cada renglón de detalle_orden (ver prisma/schema.prisma)
// en DOS contadores: cantidadGestionada (lo que resolvió Gestión) y
// cantidadComprada (lo que compró Compras). De esos dos salen los estados
// del ciclo que se muestran en el detalle de la requisición, en la lista de
// requisiciones y en el desglose de "Cantidad consolidada":
//
//   Sin aprobar            → requisición todavía NO autorizada: no hay nada
//                            que gestionar ni que comprar (estadoCompraDe).
//   En proceso de gestión → material de una requisición recién aprobada que
//                           todavía nadie ha tocado.
//   Gestionado            → unidades que resolvió Gestión (compra directa,
//                           bodega…). SÍ suman al inventario.
//   En proceso de compra  → unidades sin resolver DESPUÉS de que la
//                           requisición se empezó a trabajar: es lo que le
//                           toca al módulo Compras.
//   Comprado              → unidades que ya compró Compras. SÍ suman al
//                           inventario.
//
// Qué uno de los dos "en proceso" toca se decide por REQUISICIÓN
// (requisicionTrabajada): en cuanto Gestión registra unidades en ALGÚN
// material de una requisición, lo que quede sin resolver en TODA esa
// requisición pasa a "En proceso de compra". Mientras nadie toque nada,
// todo el material se queda en "En proceso de gestión".
//
// Nada de esto se pinta antes de la aprobación: una requisición en
// Borrador, Pendiente o Rechazada muestra "Sin aprobar" (estadoCompraDe),
// porque nadie la ha tomado todavía y "En proceso de gestión" haría
// creer lo contrario.
//
// El enum EstadoGestion (la columna estadoGestion) sigue siendo el RESUMEN
// de los dos contadores, para los filtros y el inventario: "Pendiente"
// mientras falte algo por resolver, "Entregado" (que se muestra como
// "Comprado") si el renglón se resolvió con unidades compradas y "Gestionado"
// si se resolvió solo con Gestión.
//
// La requisición ya NO se cierra sola cuando se resuelven todos sus
// renglones: se queda "Aprobada" y lo que se muestra en pantalla se calcula
// con la regla de estadoVisibleDe() de más abajo ("Pendiente a recibir" o
// "Recibido"). La suma a la existencia tampoco la hace el módulo: la
// registra el responsable de compras con "Registrar entrega" (actions.ts →
// recibirOrden).
import type { EstadoGestion, EstadoOrden } from "@prisma/client";

export type { EstadoGestion };

/** Nombre corto que se muestra en pantalla para cada estado de la base. */
export const ETIQUETAS_GESTION: Record<EstadoGestion, string> = {
  Pendiente: "Pendiente de Compra",
  Gestionado: "Gestionado",
  Entregado: "COMPRADO",
};

/** Estados que maneja el módulo Gestión. La columna Estado ya no ofrece un
 *  desplegable: la consolidación no tiene columna de conteo, el registro por
 *  solicitante vive en la ventana "Ver requisiciones"
 *  (src/app/(app)/gestion/boton-requisiciones-material.tsx). */
export const OPCIONES_GESTION: EstadoGestion[] = ["Pendiente", "Gestionado"];

/** Estados que maneja el módulo Compras: hoy los mismos dos que en Gestión,
 *  pero con su propio contador (cantidadComprada), que deja el renglón en
 *  Entregado (se muestra como "Comprado"). "Entregado" como desplegable ya no
 *  se ofrece. */
export const OPCIONES_COMPRA: EstadoGestion[] = ["Pendiente", "Gestionado"];

/* ------------------------------------------------------------------ *
 *  Los estados del ciclo: lo que se muestra en pantalla.
 * ------------------------------------------------------------------ */

/** Ciclo de vida de un material dentro de una requisición. No es el enum de
 *  la base (EstadoGestion tiene tres estados y vive por renglón): son los
 *  que ven el solicitante y los supervisores. Los cuatro primeros son el
 *  ciclo de compra como tal; "SinAprobar" es el estado PREVIO, el que lleva
 *  una requisición mientras nadie la ha autorizado (ver estadoCompraDe). */
export type EstadoCiclo = "SinAprobar" | "EnGestion" | "Gestionado" | "EnCompra" | "Entregado";

/** Nombre que se muestra en pantalla para cada estado del ciclo. */
export const ETIQUETAS_CICLO: Record<EstadoCiclo, string> = {
  SinAprobar: "Sin aprobar",
  EnGestion: "En proceso de gestión",
  Gestionado: "Gestionado",
  EnCompra: "En proceso de compra",
  Entregado: "Comprado",
};

/** Clase de la píldora del estado (ver .et-* en src/app/globals.css).
 *  "Sin aprobar" va gris, como un dato que todavía no arrancó: NO en ámbar,
 *  porque en esta app el ámbar ya significa "en proceso de gestión". */
export const CLASE_CICLO: Record<EstadoCiclo, string> = {
  SinAprobar: "et-borrador",
  EnGestion: "et-pendiente",
  Gestionado: "et-gestionado",
  EnCompra: "et-compra",
  Entregado: "et-entregado",
};

/** Orden en el que se lista el desglose de cantidades: primero lo que ya se
 *  resolvió, al final lo que apenas empieza. "SinAprobar" cierra la lista
 *  porque ni siquiera ha arrancado. */
export const ORDEN_CICLO: EstadoCiclo[] = ["Gestionado", "Entregado", "EnCompra", "EnGestion", "SinAprobar"];

/** Nombres CORTOS para la columna "Estado" de la hoja impresa: la columna es
 *  angosta y los nombres largos de ETIQUETAS_CICLO ("En proceso de gestión")
 *  se parten a la mitad de la palabra. Cada estado va en su propio renglón
 *  con su número a la par (ver estadoDeRenglonParaHoja). */
export const ETIQUETAS_HOJA: Record<EstadoCiclo, string> = {
  SinAprobar: "Sin aprobar",
  EnGestion: "En gestión",
  Gestionado: "Gestionado",
  EnCompra: "En compra",
  Entregado: "Comprado",
};

/** Mismo color que la píldora del estado, pero sin fondo: en el desglose la
 *  cifra va suelta debajo del total y un fondo la volvería ruidosa. */
export function colorDeCiclo(estado: EstadoCiclo): string {
  if (estado === "SinAprobar") return "text-tinta2";
  if (estado === "Gestionado") return "text-azul";
  if (estado === "Entregado") return "text-verde";
  if (estado === "EnCompra") return "text-morado";
  return "text-ambar";
}

/** Lo que un renglón de detalle_orden necesita para entrar al ciclo. */
export type RenglonCiclo = {
  cantidad: number;
  cantidadGestionada: number | null;
  cantidadComprada: number | null;
  estadoGestion: EstadoGestion;
  inventariado?: boolean | null;
};

/** Unidades de un material en cada estado del ciclo. Sus valores siempre
 *  suman la cantidad pedida, así que la suma del desglose coincide con la
 *  cifra que tiene al lado. */
export type CantidadesCiclo = Record<EstadoCiclo, number>;

function cantidadesEnCero(): CantidadesCiclo {
  return { SinAprobar: 0, EnGestion: 0, Gestionado: 0, EnCompra: 0, Entregado: 0 };
}

/**
 * ¿La requisición ya se trabajó? En cuanto Gestión registra unidades en
 * ALGÚN material de la requisición, lo que quede sin resolver en TODA ella
 * deja de ser "En proceso de gestión" y pasa a "En proceso de compra". Mientras
 * nadie toque nada (una requisición recién aprobada), todo su material se
 * queda en "En proceso de gestión".
 */
export function requisicionTrabajada(renglones: Iterable<RenglonCiclo>): boolean {
  for (const r of renglones) {
    if ((r.cantidadGestionada || 0) > 0 || (r.cantidadComprada || 0) > 0) return true;
    if (r.estadoGestion !== "Pendiente" || r.inventariado) return true;
  }
  return false;
}

/**
 * Reparto de UN renglón entre los estados del ciclo. `trabajada` es el
 * indicador de SU requisición (ver requisicionTrabajada) y `aprobada` si esa
 * requisición ya fue autorizada.
 *
 * Un renglón puede quedar a la mitad: uno de 2 unidades con
 * cantidadGestionada = 1 aporta 1 a Gestionado y deja 1 para el resto, que
 * va a "En proceso de compra" si la requisición ya se trabajó, a "En proceso
 * de gestión" si todavía no, y a "Sin aprobar" si la requisición ni siquiera
 * fue autorizada.
 *
 * Los dos contadores se recortan al renglón: una cifra mal guardada no puede
 * hacer que la suma del desglose dé más que la cantidad pedida, ni que lo
 * comprado pise lo gestionado.
 */
export function cantidadesDeRenglon(
  r: RenglonCiclo,
  trabajada: boolean,
  aprobada = true,
): CantidadesCiclo {
  const total = cantidadesEnCero();
  const gestionadas = Math.min(Math.max(r.cantidadGestionada || 0, 0), r.cantidad);
  const compradas = Math.min(Math.max(r.cantidadComprada || 0, 0), r.cantidad - gestionadas);
  const restante = r.cantidad - gestionadas - compradas;

  // Renglón ENTREGADO de antes de que existiera el contador de compras: su
  // cantidad entera está en cantidadGestionada (la migración la mueve al
  // contador de compras, esto es el respaldo por si alguna fila quedó atrás).
  // Se reconoce porque el contador de compras está en cero: si ya traía
  // unidades compradas, los dos contadores cuentan la verdad y no hace falta
  // tocar nada.
  if (r.estadoGestion === "Entregado" && compradas === 0) {
    total.Entregado += r.cantidad;
    return total;
  }

  total.Gestionado += gestionadas;
  total.Entregado += compradas;
  // Lo que falta sin resolver: mientras la requisición no esté aprobada no
  // hay ciclo que recorrer, así que va a "Sin aprobar" y no a ninguno de los
  // dos "en proceso".
  if (!aprobada) total.SinAprobar += restante;
  else if (trabajada) total.EnCompra += restante;
  else total.EnGestion += restante;
  return total;
}

/** Reparto de TODOS los renglones de una misma requisición: calcula sola si
 *  esa requisición ya se trabajó. Es lo que muestra el detalle. `aprobada`
 *  la pasa quien sabe el estado de la requisición (ver estadoCompraDe). */
export function cantidadesDeRequisicion(
  renglones: Iterable<RenglonCiclo>,
  aprobada = true,
): CantidadesCiclo {
  const lista = [...renglones];
  const trabajada = requisicionTrabajada(lista);
  const total = cantidadesEnCero();
  for (const r of lista) {
    const reparto = cantidadesDeRenglon(r, trabajada, aprobada);
    for (const estado of ORDEN_CICLO) total[estado] += reparto[estado];
  }
  return total;
}

/**
 * Unidades de UNA fila (o de una requisición entera) que todavía no se
 * resolvieron: ni las tomó Gestión ni las compró Compras.
 *
 * Sale de las tres bolsas del ciclo que NO están terminadas. "Sin aprobar"
 * cuenta porque es material de una requisición que todavía ni arrancó.
 */
export function pendientesDe(c: CantidadesCiclo): number {
  return c.SinAprobar + c.EnGestion + c.EnCompra;
}

/**
 * ¿La fila ya quedó completa? Todo lo que se pidió está gestionado o comprado,
 * así que en Gestión y en Compras no queda nada más que hacer.
 *
 * Es la regla con la que un material desaparece de la vista de los dos
 * módulos (soloPendientes, en src/lib/consolidacion.ts): se sigue guardando en
 * la base y Compras lo puede seguir consultando desde el filtro "Entregados" o
 * "Todos", pero la lista de trabajo ya no lo muestra.
 */
export function estaResuelta(c: CantidadesCiclo): boolean {
  return pendientesDe(c) <= 0;
}

/**
 * El MISMO desglose, pero vaciado de lo que ya se resolvió: solo quedan las
 * unidades sin gestionar ni comprar.
 *
 * Es lo que dibuja la columna de Compras cuando la lista está en "Pendientes de
 * compra": la cifra grande es lo que falta y el desglose de abajo suma lo
 * mismo, así que nunca se contradicen con lo que hay que comprar.
 */
export function pendientesDeCiclo(c: CantidadesCiclo): CantidadesCiclo {
  return {
    SinAprobar: c.SinAprobar,
    EnGestion: c.EnGestion,
    Gestionado: 0,
    EnCompra: c.EnCompra,
    Entregado: 0,
  };
}

/** ¿Esta requisición ya fue autorizada? Es la puerta del ciclo de compra:
 *  los estados que se calculan al pintar ("Pendiente a recibir", "Recibido")
 *  salen de una aprobada, así que también pasan. */
export function esRequisicionAprobada(estado: EstadoOrden): boolean {
  return estado === "Aprobada" || estado === "Recibida";
}

/**
 * Lo que puede decir la píldora de la columna "Estado de compra" (una sola
 * píldora para toda la requisición).
 *
 * Es el ciclo de unidades (EstadoCiclo) MÁS un caso que solo puede salir
 * cuando la requisición entera ya se resolvió:
 *
 *   "Gestionado y Comprado" → terminó, pero una parte la resolvió Gestión y
 *                             otra la compró Compras. Antes la píldora decía
 *                             solo "Gestionado", lo que escondía el trabajo de
 *                             Compras.
 *
 * Este tipo es SOLO de pantalla: las bolsas de unidades siguen siendo
 * EstadoCiclo (CantidadesCiclo), que nunca lleva este valor.
 */
export type EstadoCompra = EstadoCiclo | "GestionadoYComprado";

/** Nombre de cada estado de compra, para la píldora de la lista. */
export const ETIQUETAS_COMPRA: Record<EstadoCompra, string> = {
  ...ETIQUETAS_CICLO,
  GestionadoYComprado: "Gestionado y Comprado",
};

/** Clase de la píldora de cada estado de compra (ver .et-* en globals.css). */
export const CLASE_COMPRA: Record<EstadoCompra, string> = {
  ...CLASE_CICLO,
  GestionadoYComprado: "et-mixto",
};

/**
 * Estado que se muestra en la columna "Estado de compra" de la lista de
 * requisiciones (una sola píldora para toda la requisición). El detalle no lo
 * usa: ahí el desglose ya dice cuántas unidades hay de cada cosa.
 *
 * Si todavía NO está aprobada la respuesta es "SinAprobar": nadie la ha
 * tomado en cuenta y "En proceso de gestión" haría creer lo contrario.
 *
 * Ya aprobada, manda el ciclo: "En proceso de gestión" si nadie la ha tocado
 * y "En proceso de compra" si ya se empezó a trabajar pero todavía falta
 * material. Cuando ya NO falta nada, la píldora dice cómo se resolvió:
 *
 *   • todo con Gestión                    → "Gestionado"
 *   • todo comprado por Compras           → "Comprado"
 *   • una parte por cada uno              → "Gestionado y Comprado"
 */
export function estadoDeRequisicion(
  renglones: Iterable<RenglonCiclo>,
  aprobada = true,
): EstadoCompra {
  if (!aprobada) return "SinAprobar";

  const lista = [...renglones];
  if (!lista.length) return "EnGestion";

  const c = cantidadesDeRequisicion(lista, aprobada);
  if (c.EnGestion > 0) return "EnGestion";
  if (c.EnCompra > 0) return "EnCompra";

  // Resuelta por completo: cuenta cómo se resolvió, con los contadores de cada
  // renglón y, como respaldo (renglones viejos sin contador), con el estado
  // guardado del renglón.
  const gestionado = c.Gestionado > 0 || lista.some((r) => r.estadoGestion === "Gestionado");
  const comprado = c.Entregado > 0 || lista.some((r) => r.estadoGestion === "Entregado");
  if (gestionado && comprado) return "GestionadoYComprado";
  if (comprado) return "Entregado";
  return "Gestionado";
}

/**
 * Estado de compra que se pinta para una requisición entera, según SU estado
 * guardado (Borrador, Pendiente, Aprobada, Rechazada, Recibida).
 *
 * Es la única regla que decide si el ciclo existe o no, así que la lista de
 * requisiciones, el detalle y la consolidación de Gestión dicen lo mismo.
 */
export function estadoCompraDe(estado: EstadoOrden, renglones: Iterable<RenglonCiclo>): EstadoCompra {
  return estadoDeRequisicion(renglones, esRequisicionAprobada(estado));
}

/**
 * Estado de UN renglón para la columna "Estado" de la hoja impresa.
 *
 * Devuelve el ciclo completo repartido en texto, UN ESTADO POR RENGLÓN, por
 * ejemplo "Gestionado: 2\nComprado: 1", de modo que en el papel se lea,
 * renglón por renglón, qué material ya se gestionó y cuál ya se compró, con
 * su número a la par. Los estados en cero no se listan (nunca sale
 * "Gestionado: 0").
 *
 * Los nombres son los CORTOS (ETIQUETAS_HOJA): la columna es angosta y los
 * largos ("En proceso de gestión") se partirían a la mitad de la palabra.
 *
 * `trabajada` es el indicador de la REQUISICIÓN entera (ver
 * requisicionTrabajada) y `aprobada` si esa requisición ya fue autorizada:
 * sin aprobar no hay ciclo y el texto es "Sin aprobar".
 */
export function estadoDeRenglonParaHoja(
  r: RenglonCiclo,
  { trabajada, aprobada }: { trabajada: boolean; aprobada: boolean },
): string {
  if (!aprobada) return ETIQUETAS_CICLO.SinAprobar;
  const c = cantidadesDeRenglon(r, trabajada, aprobada);
  const partes = ORDEN_CICLO.filter((estado) => (c[estado] || 0) > 0).map(
    (estado) => `${ETIQUETAS_HOJA[estado]}: ${c[estado] || 0}`,
  );
  return partes.join("\n") || ETIQUETAS_HOJA.EnGestion;
}

/* ------------------------------------------------------------------ *
 *  Estado de la REQUISICIÓN entera: lo que dice la píldora.
 * ------------------------------------------------------------------ */

/** Lo que puede decir la píldora del estado de una requisición. Son los
 *  valores del enum EstadoOrden más los dos que se CALCULAN al mostrar y
 *  que no existen en la base:
 *
 *    "Pendiente a recibir" → la requisición ya tiene material gestionado o
 *                            comprado, pero el solicitante todavía no
 *                            confirmó que le llegó todo.
 *    "Recibido"            → el solicitante confirmó la recepción de TODOS
 *                            sus renglones.
 *
 *  Se calculan en pantalla a partir de los renglones: no hay migración ni
 *  valor nuevo en EstadoOrden, así que filtros y reportes siguen leyendo la
 *  columna guardada tal cual. */
export type EstadoVisible = EstadoOrden | "Pendiente a recibir" | "Recibido";

/** Lo mínimo que un renglón aporta a ese cálculo: cómo va su compra y si el
 *  solicitante ya confirmó que le llegó. */
export type RenglonRecibo = {
  estadoGestion: EstadoGestion;
  recibidoSolicitante?: boolean | null;
};

/**
 * Estado que se muestra de la requisición entera (lista, detalle, panel y la
 * ventana de requisiciones de Gestión). No cambia lo guardado: se recalcula
 * cada vez que se pinta, con estas reglas, en orden:
 *
 *   1. Borrador, Pendiente y Rechazada se quedan como están: todavía no hay
 *      nada que recibir.
 *   2. Si TODOS los renglones los confirmó el solicitante → "Recibido".
 *   3. Si ALGÚN renglón ya se resolvió (estadoGestion distinto de
 *      Pendiente, o sea gestionado o ENTREGADO) → "Pendiente a recibir".
 *   4. Si no, se queda el estado guardado ("Aprobada": nadie ha tocado nada).
 *
 * Una requisición sin renglones conserva su estado guardado.
 */
export function estadoVisibleDe(estado: EstadoOrden, renglones: Iterable<RenglonRecibo>): EstadoVisible {
  if (estado !== "Aprobada" && estado !== "Recibida") return estado;

  const lista = [...renglones];
  if (!lista.length) return estado;
  if (lista.every((r) => r.recibidoSolicitante)) return "Recibido";
  if (lista.some((r) => r.estadoGestion !== "Pendiente")) return "Pendiente a recibir";
  return estado;
}

/* ------------------------------------------------------------------ *
 *  Recibido por: quién y cuándo en la hoja impresa.
 * ------------------------------------------------------------------ */

/** Lo mínimo que la hoja impresa necesita para firmar el recuadro. */
export type RenglonReciboFecha = RenglonRecibo & { recibidoSolicitanteEn?: Date | null };

/**
 * Quién recibió la requisición y cuándo, para el recuadro "Recibido por" de
 * la hoja (página de la requisición y su PDF).
 *
 * Hay DOS formas de recibir material y la hoja debe reflejar la que de verdad
 * ocurrió:
 *
 *   1. El responsable de compras registró la entrega (recibirOrden): entonces manda
 *      lo que escribió, `recibidoPorTxt` y `fechaRecepcion`.
 *   2. El solicitante fue confirmando uno a uno que le llegó cada material
 *      (confirmarReciboProducto): nadie escribió un nombre, así que imprime el
 *      del solicitante de la requisición y, como fecha de entrega, la del
 *      ÚLTIMO material que confirmó (el momento en que quedó completa).
 *
 * Solo se aplica la segunda cuando YA está todo confirmado: a la mitad del
 * camino sigue habiendo material sin recibir y todavía no hay fecha final.
 */
export function reciboDeRequisicion(
  orden: {
    recibidoPorTxt?: string | null;
    fechaRecepcion?: Date | null;
    solicitante: { nombre: string };
  },
  renglones: RenglonReciboFecha[],
): { nombre: string | null; fecha: Date | null } {
  const lista = [...renglones];
  const escribioSubAdmin = (orden.recibidoPorTxt || "").trim().length > 0;
  const todosConfirmados = lista.length > 0 && lista.every((r) => r.recibidoSolicitante);

  // Fecha de la última confirmación del solicitante: la entrega se completó
  // cuando él marcó el último material.
  const ultimaConfirmacion = lista.reduce<Date | null>((mas, r) => {
    const en = r.recibidoSolicitanteEn;
    if (!en) return mas;
    return !mas || en > mas ? en : mas;
  }, null);

  if (escribioSubAdmin) {
    return { nombre: orden.recibidoPorTxt!.trim(), fecha: orden.fechaRecepcion ?? ultimaConfirmacion };
  }
  if (todosConfirmados) {
    return { nombre: orden.solicitante.nombre, fecha: ultimaConfirmacion };
  }
  return { nombre: null, fecha: null };
}

/** Clase de la píldora para cada estado visible (ver .et-* en globals.css). */
export const CLASE_ESTADO: Record<EstadoVisible, string> = {
  Borrador: "et-borrador",
  Pendiente: "et-pendiente",
  Aprobada: "et-aprobada",
  Rechazada: "et-rechazada",
  Recibida: "et-recibida",
  "Pendiente a recibir": "et-pendiente-recibir",
  Recibido: "et-recibido",
};

/* ------------------------------------------------------------------ *
 *  El estado guardado en la base (enum EstadoGestion) y sus filtros.
 * ------------------------------------------------------------------ */

/**
 * Estado que se muestra en una fila de la consolidación: la fila junta varios
 * renglones (una requisición por cada proveedor que pidió el material) y no
 * siempre traen el mismo estado. Manda lo conservador: si alguno sigue
 * pendiente, la fila está pendiente.
 */
export function estadoDeFila(estados: Iterable<EstadoGestion>): EstadoGestion {
  const lista = [...estados];
  if (!lista.length) return "Pendiente";
  if (lista.includes("Pendiente")) return "Pendiente";
  if (lista.includes("Gestionado")) return "Gestionado";
  return "Entregado";
}

/** ¿Se puede cambiar el estado de un material? Solo lo que está en la lista. */
export function esEstadoGestion(valor: unknown): valor is EstadoGestion {
  return valor === "Pendiente" || valor === "Gestionado" || valor === "Entregado";
}

/** Filtros de estado del módulo Compras (parámetro "estado" de la URL). */
export type FiltroEstadoCompras = "todos";

export const FILTROS_COMPRAS: { valor: FiltroEstadoCompras; etiqueta: string }[] = [];

export function normalizarFiltroEstadoCompras(valor?: string): FiltroEstadoCompras {
  return "todos";
}

/** Estado al que corresponde una fila para cada filtro de Compras. */
export function coincideFiltro(estado: EstadoGestion, filtro: FiltroEstadoCompras): boolean {
  return true;
}
