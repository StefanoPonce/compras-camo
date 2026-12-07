"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { DEPENDENCIAS, SIN_AREA_ASIGNADA } from "@/lib/dependencias";

/** Desplegable que filtra el historial de descargos de inventario por gerencia.
 *
 *  Vive en el módulo Inventario, que solo el administrador del sistema puede
 *  abrir. Cambiar la selección navega con `?gerencia=…` y la página del
 *  servidor es la que filtra; no hay que apretar ningún botón. Elegir "Todas"
 *  quita el parámetro y devuelve la lista completa. */
export default function FiltroGerenciaInventario({ valor }: { valor: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <select
      id="filtro-gerencia-inventario"
      className="campo-input"
      defaultValue={valor || ""}
      onChange={(evento) => {
        const elegido = evento.target.value;
        const params = new URLSearchParams(searchParams.toString());
        if (elegido) params.set("gerencia", elegido);
        else params.delete("gerencia");
        router.replace(`${pathname}?${params.toString()}`);
      }}
    >
      <option value="">Todas las gerencias</option>
      <option value={SIN_AREA_ASIGNADA}>Sin gerencia asignada</option>
      {DEPENDENCIAS.map((d) => (
        <option key={d.valor} value={d.valor}>{d.etiqueta}</option>
      ))}
    </select>
  );
}
