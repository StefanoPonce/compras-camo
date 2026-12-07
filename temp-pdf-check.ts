// Temporal: genera un PDF de ejemplo de la requisición para revisión visual.
// Orientación: la que diga el 1.er argumento (`node ... vertical`), por
// omisión horizontal.
import { writeFileSync } from "node:fs";
import { crearRequisicionPdf } from "@/lib/pdf-requisicion";
import { COLUMNAS_POR_OMISION, definicionDe } from "@/lib/columnas-requisicion";
import { orientacionDe } from "@/lib/orientacion-hoja";

async function main() {
  const pdf = await crearRequisicionPdf({
    folio: "OC-2026-0003",
    fecha: "19 de noviembre de 2026",
    area: "Logística",
    dependencia: "Gerencia de Operaciones",
    justificacion: "Se requiere para el área de Neurocirugía, según solicitud del personal médico.",
    esRechazada: false,
    solicitadoPor: { nombre: "María López", fecha: "19 de noviembre de 2026" },
    aprobadoPor: { nombre: "Juan Pérez", fecha: "19 de noviembre de 2026" },
    recibidoPor: { nombre: "—", fecha: "—" },
    columnas: COLUMNAS_POR_OMISION.filter((c) => c.visible).map((c) => definicionDe(c.id)),
    orientacion: orientacionDe(process.argv[2]),
    items: [
      {
        no: "1",
        descripcion: "CUCHARAS DE METAL PEQUEÑAS",
        categoria: "ASEO, LIMPIEZA Y DESECHABLES : REPUESTOS, ACCESORIOS, UTILES Y MATERIALES",
        codigo: "278",
        unidad: "Unidad",
        cantidad: "2",
        programa: "3.1.1 Neurocirugia FD",
        proveedor: "—",
        estado: "En gestión: 2",
      },
      {
        no: "2",
        descripcion: "ACETAMINOFEN",
        categoria: "SUMINSTRO DE CLINICA Y MEDICINAS",
        codigo: "301",
        unidad: "Caja",
        cantidad: "1",
        programa: "4.1.2 Cuidado de Pie Diabetico",
        proveedor: "—",
        estado: "Gestionado: 1",
      },
      {
        no: "3",
        descripcion: "ALMOHADILLA PARA SELLO ROJA",
        categoria: "OFICINA : UTILES Y MATERIALES",
        codigo: "585",
        unidad: "Unidad",
        cantidad: "3",
        programa: "4.2.4 Gastroenterología",
        proveedor: "—",
        estado: "Gestionado: 1\nComprado: 2",
      },
    ],
  });
  const salida = "C:/Users/stefa/AppData/Local/Temp/opencode/requisicion-ejemplo.pdf";
  writeFileSync(salida, Buffer.from(pdf));
  console.log(salida);
}

main();
