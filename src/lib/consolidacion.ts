import { prisma } from "@/lib/prisma";
import type { Prisma, Material, Proveedor, EstadoGestion } from "@prisma/client";
import { cantidadesDeRenglon, esRequisicionAprobada, estaResuelta, requisicionTrabajada, type CantidadesCiclo } from "@/lib/estado-gestion";
import { etiquetaUnidad } from "@/lib/unidades";

/** "CAJA" o, si el mismo material se pidió de varias formas, "CAJA / ROLLO". */
export function unidadesDe(unidades: Set<string>): string {
  const lista = [...unidades];
  return lista.length ? lista.map(etiquetaUnidad).join(" / ") : "—";
}

export type FiltroConsolidacion = "aprobadas" | "pendientes" | "abiertas";

export type OrdenConsolidacion = Prisma.OrdenCompraGetPayload<{
  include: {
    proveedor: true;
    solicitante: true;
    items: { include: { material: true; proveedor: true } };
  };
}>;

export type ItemConsolidado = {
  material: Material;
  cantidad: number;
  folios: Set<string>;
  /** Unidades en las que se pidió este material. Casi siempre es una sola;
   *  si el mismo material se pidió de dos formas, se muestran todas. */
  unidades: Set<string>;
  /** Fecha más antigua entre las requisiciones que traen este material: es la
   *  que se muestra en la columna "Fecha" de Gestión y Compras. */
  fecha: Date;
  /** Estado guardado en cada renglón que trae este material. La fila muestra
   *  el combinado con estadoDeFila() de src/lib/estado-gestion.ts, que es lo
   *  que usan los filtros del módulo Compras. */
  estados: Set<EstadoGestion>;
  /** Unidades de esta fila en cada estado del ciclo (Sin aprobar · En
   *  proceso de gestión · Gestionado · En proceso de compra · Entregado).
   *  La suma de todos los valores da `cantidad`, así que el desglose siempre
   *  cuadra con la cifra de al lado y con lo que se ve en el detalle de cada
   *  requisición. */
  cantidades: CantidadesCiclo;
  /** Proveedores que aportan este material. Puede haber más de uno cuando
   *  requisiciones distintas lo pidieron a proveedores distintos: la fila es
   *  única (la consolidación ya no se separa por proveedor) y acá quedan
   *  registrados todos. Vacío si ninguna requisición trae proveedor. */
  proveedores: Proveedor[];
};

/** Resultado de la consolidación. Ya NO se separa por proveedor: es una sola
 *  lista de materiales, cada uno con su total y con todos los proveedores
 *  que lo aportan. */
export type GrupoConsolidado = {
  ordenes: OrdenConsolidacion[];
  items: ItemConsolidado[];
  unidades: number;
};

export const FILTROS_CONSOLIDACION: { valor: FiltroConsolidacion; etiqueta: string }[] = [
  { valor: "aprobadas", etiqueta: "Aprobadas" },
  { valor: "pendientes", etiqueta: "Pendientes" },
  { valor: "abiertas", etiqueta: "Pendientes y aprobadas" },
];

export function normalizarFiltroConsolidacion(valor?: string): FiltroConsolidacion {
  return valor === "pendientes" || valor === "abiertas" ? valor : "aprobadas";
}

function estadosDelFiltro(filtro: FiltroConsolidacion): ("Pendiente" | "Aprobada")[] {
  if (filtro === "pendientes") return ["Pendiente"];
  if (filtro === "abiertas") return ["Pendiente", "Aprobada"];
  return ["Aprobada"];
}

export async function obtenerConsolidacion({
  filtro,
  q,
}: {
  filtro: FiltroConsolidacion;
  q?: string;
}): Promise<{ ordenes: OrdenConsolidacion[]; grupos: GrupoConsolidado[] }> {
  const busqueda = q?.trim() || "";
  const ordenes = await prisma.ordenCompra.findMany({
    where: {
      estado: { in: estadosDelFiltro(filtro) },
      ...(busqueda
        ? {
            OR: [
              { folio: { contains: busqueda, mode: "insensitive" } },
              { proveedor: { nombre: { contains: busqueda, mode: "insensitive" } } },
              { solicitante: { nombre: { contains: busqueda, mode: "insensitive" } } },
              {
                items: {
                  some: {
                    material: {
                      OR: [
                        { codigo: { contains: busqueda, mode: "insensitive" } },
                        { nombre: { contains: busqueda, mode: "insensitive" } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    },
    include: {
      proveedor: true,
      solicitante: true,
      items: { include: { material: true, proveedor: true } },
    },
    orderBy: [{ fecha: "asc" }, { folio: "asc" }],
  });

  return { ordenes, grupos: agruparConsolidacion(ordenes) };
}

export function agruparConsolidacion(ordenes: OrdenConsolidacion[]): GrupoConsolidado[] {
  // La consolidación ya no se separa por proveedor: todos los materiales van
  // en UNA sola lista. El mismo material pedido a proveedores distintos
  // aparece una única vez, con la suma de todas las unidades y con todos sus
  // proveedores registrados en `proveedores`.
  const porMaterial = new Map<number, ItemConsolidado>();

  for (const orden of ordenes) {
    // ¿La requisición ya se trabajó? Decide si lo que queda sin resolver en
    // sus renglones se muestra como "En proceso de gestión" o como "En
    // proceso de compra" (la regla es por requisición, no por material).
    const trabajada = requisicionTrabajada(orden.items);
    // …y si todavía no está aprobada, no hay ciclo que mostrar: esas
    // unidades van a "Sin aprobar" y no a ninguno de los dos "en proceso".
    const aprobada = esRequisicionAprobada(orden.estado);
    for (const item of orden.items) {
      // El proveedor del renglón manda; las órdenes antiguas pueden no tenerlo
      // guardado y deben seguir contando con el proveedor general de la orden.
      const proveedor = item.proveedor ?? orden.proveedor;
      const material = item.material;
      const actual = porMaterial.get(material.id) || {
        material,
        cantidad: 0,
        folios: new Set<string>(),
        unidades: new Set<string>(),
        fecha: orden.fecha,
        estados: new Set<EstadoGestion>(),
        cantidades: { SinAprobar: 0, EnGestion: 0, Gestionado: 0, EnCompra: 0, Entregado: 0 },
        proveedores: [] as Proveedor[],
      };
      actual.cantidad += item.cantidad;
      // El desglose por estado sale de las unidades gestionadas y compradas
      // de CADA renglón, no de su estado: así una fila a la mitad (1 de 2
      // gestionadas) se desglosa igual que una que está completa.
      const reparto = cantidadesDeRenglon(item, trabajada, aprobada);
      actual.cantidades.SinAprobar += reparto.SinAprobar;
      actual.cantidades.EnGestion += reparto.EnGestion;
      actual.cantidades.Gestionado += reparto.Gestionado;
      actual.cantidades.EnCompra += reparto.EnCompra;
      actual.cantidades.Entregado += reparto.Entregado;
      actual.folios.add(orden.folio);
      // La unidad es la del renglón, no la del catálogo: el solicitante pudo
      // pedirlo en una medida distinta a la que tiene registrada.
      actual.unidades.add(item.unidad || material.unidad);
      // La fecha más vieja es la que cuenta: indica desde cuándo se pide.
      if (orden.fecha < actual.fecha) actual.fecha = orden.fecha;
      actual.estados.add(item.estadoGestion);
      // Un material puede venir de varios proveedores: se acumulan todos los
      // distintos (sin repetir) para mostrarlos en su columna.
      if (proveedor && !actual.proveedores.some((p) => p.id === proveedor.id)) {
        actual.proveedores.push(proveedor);
      }
      porMaterial.set(material.id, actual);
    }
  }

  const items = [...porMaterial.values()].sort((a, b) => a.material.codigo.localeCompare(b.material.codigo));

  // Una sola lista consolidada: si no hay nada, no se devuelve ningún grupo.
  if (!items.length) return [];

  return [
    {
      ordenes: [...ordenes].sort((a, b) => a.fecha.getTime() - b.fecha.getTime()),
      items,
      unidades: items.reduce((suma, item) => suma + item.cantidad, 0),
    },
  ];
}

/**
 * Deja SOLO las filas que todavía tienen unidades sin resolver y recorta cada
 * grupo a las requisiciones que aportan esas filas.
 *
 * Es lo que usan la vista de Gestión y la de Compras para que un material 100%
 * gestionado o comprado se desaparezca de la pantalla: ya no hay nada que
 * anotar en él, así que la lista de trabajo deja de mostrarlo. NO borra nada de
 * la base y tampoco toca lo que exportan los reportes, que siguen trayendo el
 * consolidado completo.
 *
 * La regla es la de estaResuelta() (src/lib/estado-gestion.ts) y no la del
 * estado guardado, para que una fila que ya no tiene unidades pendientes no
 * quede visible solo porque su columna de estado diga otra cosa.
 */
export function soloPendientes(grupos: GrupoConsolidado[]): GrupoConsolidado[] {
  const resultado: GrupoConsolidado[] = [];

  for (const grupo of grupos) {
    const items = grupo.items.filter((item) => !estaResuelta(item.cantidades));
    if (!items.length) continue;

    const idsVistos = new Set<number>();
    const ordenes = grupo.ordenes.filter((orden) => {
      const aporta = items.some((item) =>
        orden.items.some((renglon) => renglon.material.id === item.material.id),
      );
      if (!aporta || idsVistos.has(orden.id)) return false;
      idsVistos.add(orden.id);
      return true;
    });

    resultado.push({
      ...grupo,
      items,
      ordenes,
      unidades: items.reduce((suma, item) => suma + item.cantidad, 0),
    });
  }

  return resultado;
}

/**
 * Deja solo los materiales de la categoría indicada (cadena vacía = todas) y
 * recorta cada grupo a las requisiciones que aportan esos materiales. Lo usan
 * el módulo Compras y sus exportaciones para que el Excel/PDF traigan
 * exactamente lo que se ve en pantalla.
 */
export function filtrarPorCategoria(
  grupos: GrupoConsolidado[],
  categoria: string,
): GrupoConsolidado[] {
  const buscada = categoria.trim();
  if (!buscada) return grupos;

  const resultado: GrupoConsolidado[] = [];
  for (const grupo of grupos) {
    const items = grupo.items.filter((item) => item.material.categoria === buscada);
    if (!items.length) continue;

    const idsVistos = new Set<number>();
    const ordenes = grupo.ordenes.filter((orden) => {
      const aporta = items.some((item) =>
        orden.items.some((renglon) => renglon.material.id === item.material.id),
      );
      if (!aporta || idsVistos.has(orden.id)) return false;
      idsVistos.add(orden.id);
      return true;
    });

    resultado.push({
      ...grupo,
      items,
      ordenes,
      unidades: items.reduce((suma, item) => suma + item.cantidad, 0),
    });
  }

  return resultado;
}
