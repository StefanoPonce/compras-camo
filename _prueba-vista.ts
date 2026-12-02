// Prueba rápida de la regla "lo resuelto se va de la vista":
//   node --env-file=.env node_modules\tsx\dist\cli.mjs _prueba-vista.ts
import {
  cantidadesDeRenglon,
  estaResuelta,
  pendientesDe,
  pendientesDeCiclo,
  type CantidadesCiclo,
} from "@/lib/estado-gestion";
import {
  soloPendientes,
  type GrupoConsolidado,
  type ItemConsolidado,
  type OrdenConsolidacion,
} from "@/lib/consolidacion";

let fallos = 0;
function ok(condicion: boolean, texto: string) {
  if (condicion) console.log("  ok  " + texto);
  else {
    fallos++;
    console.log("FALLO " + texto);
  }
}

/* 1. Reparto de un renglón a la mitad: 3 pedidas, 1 gestionada y 1 comprada. */
const aLaMitad = cantidadesDeRenglon(
  { cantidad: 3, cantidadGestionada: 1, cantidadComprada: 1, estadoGestion: "Pendiente" },
  true,
);
ok(aLaMitad.Gestionado === 1 && aLaMitad.Entregado === 1 && aLaMitad.EnCompra === 1,
  "renglón a la mitad reparte 1 gestionado · 1 comprado · 1 en compra");
ok(pendientesDe(aLaMitad) === 1, "queda 1 unidad pendiente");
ok(!estaResuelta(aLaMitad), "un renglón a la mitad NO está resuelto");

const completo = cantidadesDeRenglon(
  { cantidad: 3, cantidadGestionada: 3, cantidadComprada: 0, estadoGestion: "Gestionado" },
  true,
);
ok(estaResuelta(completo), "3 de 3 gestionadas = resuelto");

const soloComprado = cantidadesDeRenglon(
  { cantidad: 2, cantidadGestionada: 0, cantidadComprada: 2, estadoGestion: "Entregado" },
  true,
);
ok(estaResuelta(soloComprado), "2 de 2 compradas = resuelto");

/* 2. una fila de la consolidación y dos requisiciones. */
function item(id: number, cantidades: CantidadesCiclo, folio: string): ItemConsolidado {
  const cantidad =
    cantidades.SinAprobar + cantidades.EnGestion + cantidades.Gestionado + cantidades.EnCompra + cantidades.Entregado;
  return {
    material: { id, codigo: "M" + id, nombre: "Material " + id } as unknown as ItemConsolidado["material"],
    cantidad,
    folios: new Set([folio]),
    unidades: new Set(["CAJA"]),
    fecha: new Date(),
    estados: new Set(),
    cantidades,
    proveedores: [],
  };
}

function orden(id: number, folio: string, materiales: number[]): OrdenConsolidacion {
  return {
    id,
    folio,
    fecha: new Date(),
    estado: "Aprobada",
    items: materiales.map((materialId) => ({ materialId, material: { id: materialId } })),
  } as unknown as OrdenConsolidacion;
}

const grupo: GrupoConsolidado = {
  ordenes: [orden(1, "REQ-1", [1, 2]), orden(2, "REQ-2", [2])],
  items: [
    // Material 1: 4 unidades, TODAS gestionadas → se tiene que ir.
    item(1, { SinAprobar: 0, EnGestion: 0, Gestionado: 4, EnCompra: 0, Entregado: 0 }, "REQ-1"),
    // Material 2: 4 pedidas, 2 gestionadas y 2 sin resolver → se queda.
    item(2, { SinAprobar: 0, EnGestion: 0, Gestionado: 2, EnCompra: 0, Entregado: 0 }, "REQ-1"),
  ],
  unidades: 8,
};
// El material 2 también lo pide REQ-2, con sus 2 unidades todavía en gestión.
grupo.items[1].cantidad = 6;
grupo.items[1].cantidades.EnGestion = 2;

const visibles = soloPendientes([grupo]);

ok(visibles.length === 1, "el grupo sobrevive porque todavía hay material pendiente");
ok(visibles[0].items.length === 1 && visibles[0].items[0].material.id === 2,
  "se va el material 1 (100% gestionado) y queda el 2");
ok(visibles[0].unidades === 6, "las unidades visibles son las del material 2 (6)");
ok(visibles[0].ordenes.length === 2, "siguen las dos requisiciones, porque las dos aportan el material 2");
ok(visibles[0].ordenes.every((o) => o.items.some((i) => i.material.id === 2)),
  "ninguna requisición sin material visible queda en la lista");

/* 3. Todo resuelto: no queda nada que mostrar. */
const todoResuelto: GrupoConsolidado = {
  ordenes: [orden(3, "REQ-3", [3])],
  items: [
    item(3, { SinAprobar: 0, EnGestion: 0, Gestionado: 0, EnCompra: 0, Entregado: 5 }, "REQ-3"),
  ],
  unidades: 5,
};
ok(soloPendientes([todoResuelto]).length === 0, "una fila 100% comprada desaparece de la vista");

/* 4. Una requisición sin aprobar nunca se considera resuelta. */
const sinAprobar = cantidadesDeRenglon(
  { cantidad: 2, cantidadGestionada: 0, cantidadComprada: 0, estadoGestion: "Pendiente" },
  false,
  false,
);
ok(!estaResuelta(sinAprobar), "material de requisición sin aprobar NO desaparece");

/* 5. La columna de Compras: solo lo que falta, y el desglose sumando lo mismo. */
const loQueFalta = pendientesDeCiclo(aLaMitad);
ok(loQueFalta.Gestionado === 0 && loQueFalta.Entregado === 0,
  "lo que falta deja fuera lo ya gestionado y lo ya comprado");
ok(loQueFalta.EnCompra === 1, "y conserva la unidad pendiente");
ok(
  Object.values(loQueFalta).reduce((a, b) => a + b, 0) === pendientesDe(aLaMitad),
  "la suma del desglose da exactamente la cifra grande",
);
ok(pendientesDeCiclo(completo).EnGestion + pendientesDeCiclo(completo).EnCompra === 0,
  "una fila completa no tiene nada por comprar (0 en la columna)");

console.log(fallos ? `\n${fallos} fallaron` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
