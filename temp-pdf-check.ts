// Temporal: genera un PDF de ejemplo de la requisición para revisión visual.
import { writeFileSync } from "node:fs";
import { crearRequisicionPdf } from "@/lib/pdf-requisicion";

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
    items: [
      {
        descripcion: "CUCHARAS DE METAL PEQUEÑAS",
        categoria: "ASEO, LIMPIEZA Y DESECHABLES : REPUESTOS, ACCESORIOS, UTILES Y MATERIALES",
        codigo: "278",
        unidad: "Unidad",
        cantidad: "2",
        programa: "3.1.1 Neurocirugia FD",
        proveedor: "—",
      },
      {
        descripcion: "ACETAMINOFEN",
        categoria: "SUMINSTRO DE CLINICA Y MEDICINAS",
        codigo: "301",
        unidad: "Caja",
        cantidad: "1",
        programa: "4.1.2 Cuidado de Pie Diabetico",
        proveedor: "—",
      },
      {
        descripcion: "ALMOHADILLA PARA SELLO ROJA",
        categoria: "OFICINA : UTILES Y MATERIALES",
        codigo: "585",
        unidad: "Unidad",
        cantidad: "3",
        programa: "4.2.4 Gastroenterología",
        proveedor: "—",
      },
    ],
  });
  const salida = "C:/Users/stefa/AppData/Local/Temp/opencode/requisicion-ejemplo.pdf";
  writeFileSync(salida, Buffer.from(pdf));
  console.log(salida);
}

main();
