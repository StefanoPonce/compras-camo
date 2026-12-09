// Lógica de los reportes de /reportes.
//
// La página y la exportación a Excel usan estas mismas funciones para que los
// números de uno y otro nunca se contradigan: si se cambian las reglas de
// qué entra al reporte, cambian en los dos lados a la vez.

import type { EstadoGestion, Material } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { unidadesDe } from "@/lib/consolidacion";
import { cantidadesDeRenglon } from "@/lib/estado-gestion";

export const ESTADOS_VALIDOS = ["Pendiente", "Aprobada", "Rechazada", "Recibida"] as const;

export type EstadoOrden = (typeof ESTADOS_VALIDOS)[number];

/** Renglón de una requisición tal como lo trae Prisma: lo que se pide más los
 *  contadores de lo que ya se gestionó y lo que ya se compró. Son los mismos
 *  campos que necesita RenglonCiclo, así que se puede repartir con
 *  cantidadesDeRenglon y el número sale igual que en el resto de la app. */
export type ItemOrdenReporte = {
  materialId: number;
  cantidad: number;
  unidad: string;
  cantidadGestionada: number;
  cantidadComprada: number;
  estadoGestion: EstadoGestion;
  material: Material;
};

export type OrdenReporte = {
  id: number;
  folio: string;
  fecha: Date;
  estado: EstadoOrden;
  proveedorId: number | null;
  proveedor: { id: number; nombre: string } | null;
  items: ItemOrdenReporte[];
};

export type FilaEstado = { estado: string; cant: number; unidades: number };
export type FilaProveedor = { nombre: string; ordenes: number; unidades: number; materiales: number };
export type FilaMaterial = {
  material: Material;
  cantidad: number;
  requisiciones: number;
  unidades: string;
};
export type FilaCategoria = { categoria: string; cantidad: number; materiales: number };

export type DatosReporte = {
  ordenes: OrdenReporte[];
  filasEstado: FilaEstado[];
  filasProveedor: FilaProveedor[];
  filasMaterial: FilaMaterial[];
  filasCategoria: FilaCategoria[];
  unidadesCompradas: number;
};

/** Tipos de reporte del desplegable "Tipo de reporte" de /reportes.
 *  Los dos comparten el mismo período y el mismo filtro de estados; cambia
 *  QUÉ se cuenta en las tablas. */
export const TIPOS_REPORTE = ["gestionado", "comprados", "ambos"] as const;

export type TipoReporte = (typeof TIPOS_REPORTE)[number];

/** Traduce el parámetro "reporte" de la URL a un tipo válido. Lo que no sea
 *  uno de los dos cae a "gestionado", que es lo que se ve por omisión.
 *  "insumos" era el nombre viejo de "comprados": se conserva para que los
 *  enlaces y reportes guardados con ese valor sigan abriendo lo mismo. */
export function normalizarTipoReporte(reporte: string | null | undefined): TipoReporte {
  if (reporte === "insumos") return "comprados";
  return (TIPOS_REPORTE as readonly string[]).includes(reporte ?? "")
    ? (reporte as TipoReporte)
    : "gestionado";
}

/** Título del reporte, igual en pantalla, en el Excel y en el PDF. */
export function tituloReporte(tipo: TipoReporte): string {
  if (tipo === "comprados") return "Reporte de compras realizadas";
  if (tipo === "ambos") return "Reporte completo (gestión y compras)";
  return "Reporte de gestión de compras";
}

/** Nombre corto del archivo descargado (sin fecha): reporte-compras-… */
export function nombreArchivoReporte(tipo: TipoReporte): string {
  if (tipo === "comprados") return "reporte-compras";
  if (tipo === "ambos") return "reporte-completo";
  return "reporte-gestion";
}

/**
 * Cuántas unidades de ESTE renglón ya compró el módulo Compras.
 *
 * Es la cifra que entra al reporte "comprados": los contadores se recortan al
 * renglón y un renglón "Entregado" de antes de que existiera el contador de
 * compras aporta su cantidad entera (mismas reglas que el desglose de estados,
 * así el reporte no dice otra cosa que lo que muestran las pantallas).
 */
export function unidadesCompradasDe(item: ItemOrdenReporte): number {
  return cantidadesDeRenglon(item, true, true).Entregado;
}

/** En los reportes el estado "Recibida" se muestra como "Entregada". */
export function nombreEstado(estado: string): string {
  return estado === "Recibida" ? "Entregada" : estado;
}

export function primerDiaDelMes(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export function hoy(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Fecha corta para encabezados: "05 ene 2026". */
export function fecha(d: Date | string): string {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Traduce el parámetro "estado" de la URL a los estados que entran al reporte.
 *
 *   "AR"      → aprobadas y entregadas (lo que se ve por omisión)
 *   "todas"   → todos los estados jugables
 *   un estado → solo ese estado
 *
 * El borrador nunca entra: es un trabajo a medias que todavía no se ha enviado.
 */
export function estadosDelFiltro(estadoParam: string | null | undefined): EstadoOrden[] {
  if (estadoParam === "AR") return ["Aprobada", "Recibida"];
  if ((ESTADOS_VALIDOS as readonly string[]).includes(estadoParam ?? "")) {
    return [estadoParam as EstadoOrden];
  }
  return [...ESTADOS_VALIDOS];
}

/** Etiqueta del filtro para ponerla en el título del reporte exportado. */
export function etiquetaFiltro(estadoParam: string | null | undefined): string {
  if (estadoParam === "AR") return "Aprobadas y entregadas";
  if (estadoParam === "todas") return "Todas las requisiciones";
  if ((ESTADOS_VALIDOS as readonly string[]).includes(estadoParam ?? "")) {
    return `Solo ${nombreEstado(estadoParam as string).toLowerCase()}`;
  }
  return "Todas las requisiciones";
}

/**
 * Arma el reporte: trae las órdenes del período y las agrupa por estado, por
 * proveedor, por material y por categoría.
 *
 * `tipo` decide qué cuenta en las tablas:
 *
 *   "gestionado" → las requisiciones del período con lo que se pidió completo.
 *   "comprados"  → solo lo que el módulo Compras ya registró como comprado:
 *                  las requisiciones sin unidades compradas no entran y cada
 *                  renglón aporta su cantidadComprada, no la que se pidió.
 *   "ambos"      → todas las requisiciones del período (como gestión) y se
 *                  muestran todas las tablas (estado, proveedor, material,
 *                  categoría) usando las cantidades pedidas.
 *
 * El filtro `estado` se aplica encima, en los tres casos.
 */
export async function obtenerReporte({
  desde,
  hasta,
  estado,
  tipo = "gestionado",
}: {
  desde: string;
  hasta: string;
  estado?: string | null;
  tipo?: TipoReporte;
}): Promise<DatosReporte> {
  const estados = estadosDelFiltro(estado);

  const traídas = (await prisma.ordenCompra.findMany({
    where: {
      fecha: { gte: new Date(desde + "T00:00:00"), lte: new Date(hasta + "T23:59:59") },
      estado: { in: estados },
    },
    include: { proveedor: true, items: { include: { material: true } } },
    orderBy: { fecha: "asc" },
  })) as unknown as OrdenReporte[];

  // En el reporte "comprados" cada renglón se queda SOLO con las unidades que
  // Compras ya compró: los que no llevan nada comprado se caen, y la
  // requisición sale del reporte si queda sin renglones. Así las cuatro
  // tablas de abajo (estado, proveedor, material y categoría) cuentan lo
  // mismo sin tener que repetir la condición en cada una.
  const ordenes: OrdenReporte[] =
    tipo === "comprados"
      ? traídas
          .map((o) => ({
            ...o,
            items: o.items
              .map((it) => ({ ...it, cantidad: unidadesCompradasDe(it) }))
              .filter((it) => it.cantidad > 0),
          }))
          .filter((o) => o.items.length > 0)
      : traídas;

  // Unidades por estado: cada renglón aporta las unidades que pide la orden.
  const unidadesDeLaOrden = (o: OrdenReporte) => o.items.reduce((s, it) => s + it.cantidad, 0);

  const porEstado = new Map<string, { cant: number; unidades: number }>();
  for (const o of ordenes) {
    const actual = porEstado.get(o.estado) || { cant: 0, unidades: 0 };
    actual.cant += 1;
    actual.unidades += unidadesDeLaOrden(o);
    porEstado.set(o.estado, actual);
  }
  const filasEstado: FilaEstado[] = ESTADOS_VALIDOS.map((e) => {
    const v = porEstado.get(e) || { cant: 0, unidades: 0 };
    return { estado: nombreEstado(e), cant: v.cant, unidades: v.unidades };
  });

  // El proveedor es opcional, así que puede faltar. Esas requisiciones se
  // cuentan en su propia fila ("Sin proveedor") y no se pierden del reporte.
  const SIN_PROVEEDOR = 0;
  const porProveedor = new Map<number, { nombre: string; ordenes: number; unidades: number; materiales: Set<number> }>();
  for (const o of ordenes) {
    const clave = o.proveedorId ?? SIN_PROVEEDOR;
    const actual = porProveedor.get(clave) || {
      nombre: o.proveedor?.nombre ?? "Sin proveedor",
      ordenes: 0,
      unidades: 0,
      materiales: new Set<number>(),
    };
    actual.ordenes += 1;
    actual.unidades += unidadesDeLaOrden(o);
    for (const it of o.items) actual.materiales.add(it.materialId);
    porProveedor.set(clave, actual);
  }
  const filasProveedor: FilaProveedor[] = [...porProveedor.values()]
    .map((p) => ({ ...p, materiales: p.materiales.size }))
    .sort((a, b) => (a.nombre === "Sin proveedor" ? 1 : 0) - (b.nombre === "Sin proveedor" ? 1 : 0) || b.unidades - a.unidades);

  const porMaterial = new Map<number, { material: Material; cantidad: number; requisiciones: Set<number>; medidas: Set<string> }>();
  for (const o of ordenes) {
    for (const it of o.items) {
      const actual = porMaterial.get(it.materialId) || {
        material: it.material,
        cantidad: 0,
        requisiciones: new Set<number>(),
        medidas: new Set<string>(),
      };
      actual.cantidad += it.cantidad;
      actual.requisiciones.add(o.id);
      // La unidad es la del renglón, no la del catálogo.
      actual.medidas.add(it.unidad || it.material.unidad);
      porMaterial.set(it.materialId, actual);
    }
  }
  const filasMaterial: FilaMaterial[] = [...porMaterial.values()]
    .map((m) => ({ ...m, requisiciones: m.requisiciones.size, unidades: unidadesDe(m.medidas) }))
    .sort((a, b) => b.cantidad - a.cantidad);
  const unidadesCompradas = filasMaterial.reduce((s, m) => s + m.cantidad, 0);

  const porCategoria = new Map<string, { cantidad: number; materiales: Set<number> }>();
  for (const o of ordenes) {
    for (const it of o.items) {
      const cat = it.material.categoria;
      const actual = porCategoria.get(cat) || { cantidad: 0, materiales: new Set<number>() };
      actual.cantidad += it.cantidad;
      actual.materiales.add(it.materialId);
      porCategoria.set(cat, actual);
    }
  }
  const filasCategoria: FilaCategoria[] = [...porCategoria.entries()]
    .map(([categoria, v]) => ({ categoria, cantidad: v.cantidad, materiales: v.materiales.size }))
    .sort((a, b) => b.cantidad - a.cantidad);

  return { ordenes, filasEstado, filasProveedor, filasMaterial, filasCategoria, unidadesCompradas };
}
