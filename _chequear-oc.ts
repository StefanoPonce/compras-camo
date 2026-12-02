// Chequeo rápido (solo lectura): estado real de los renglones de una folio.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const folio = process.argv[2] || "OC-2026-0002";
  const orden = await prisma.ordenCompra.findUnique({
    where: { folio },
    include: {
      items: {
        include: { material: { select: { codigo: true, nombre: true } } },
        orderBy: { id: "asc" },
      },
    },
  });
  if (!orden) {
    console.log(`No existe la requisición ${folio}`);
    return;
  }
  console.log(`Folio: ${orden.folio} | estado orden: ${orden.estado} | fecha: ${orden.fecha.toISOString()}`);
  for (const r of orden.items) {
    console.log(
      [
        `detalle#${r.id}`,
        `mat=${r.material.codigo} ${r.material.nombre}`,
        `cantidad=${r.cantidad}`,
        `estadoGestion=${r.estadoGestion}`,
        `gestionada=${r.cantidadGestionada}`,
        `comprada=${r.cantidadComprada}`,
        `inventariado=${r.inventariado}`,
        `recibidoSolicitante=${r.recibidoSolicitante}`,
      ].join(" | "),
    );
  }

  // También: cuántas filas de la consolidación quedarían visibles en Compras
  // con el filtro por defecto "pendiente".
  const aprobadas = await prisma.ordenCompra.findMany({
    where: { estado: "Aprobada" },
    include: { items: true },
  });
  const porMaterial = new Map<number, { codigo: string; estados: Set<string>; cant: number }>();
  for (const o of aprobadas) {
    for (const it of o.items) {
      const actual =
        porMaterial.get(it.materialId) ||
        { codigo: "", estados: new Set<string>(), cant: 0 };
      actual.codigo = String(it.materialId);
      actual.estados.add(it.estadoGestion);
      actual.cant += it.cantidad;
      porMaterial.set(it.materialId, actual);
    }
  }
  const visibles = [...porMaterial.values()].filter((m) => m.estados.has("Pendiente"));
  const soloEntregados = [...porMaterial.values()].filter(
    (m) => !m.estados.has("Pendiente") && m.estados.has("Entregado"),
  );
  const soloGestionados = [...porMaterial.values()].filter(
    (m) => !m.estados.has("Pendiente") && m.estados.has("Gestionado") && !m.estados.has("Entregado"),
  );
  console.log(
    `\nEn Compras con filtro "pendiente" se ven ${visibles.length} material(es); ` +
      `${soloEntregados.length} totalmente Entregado; ${soloGestionados.length} totalmente Gestionado.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
