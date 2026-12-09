import Link from "next/link";
import ImagenMaterial from "../imagen-material";
import BotonRequisicionesMaterial, {
  type RequisicionDelMaterial,
} from "./boton-requisiciones-material";
import {
  unidadesDe,
  type GrupoConsolidado,
  type OrdenConsolidacion,
} from "@/lib/consolidacion";
import DesgloseCantidades from "../desglose-cantidades";
import { etiquetaUnidad } from "@/lib/unidades";
import { estadoVisibleDe, pendientesDe, pendientesDeCiclo } from "@/lib/estado-gestion";

/** Columnas, en el orden que piden Gestión y Compras:
 *  Fecha · Imagen · Código · Material · Categoría · Unidad · Cantidad
 *  consolidada · Origen (y al final, solo en pantalla, el botón que abre la
 *  lista de requisiciones del material, que es donde se registra lo
 *  gestionado o comprado de cada solicitante). */
function fecha(d: Date) {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" });
}

function numero(n: number) {
  return n.toLocaleString("es-HN");
}

/** Las requisiciones del grupo que solicitan este material, con lo que pide
 *  cada una Y su propio renglón: es la lista que abre el botón del renglón y
 *  coincide con los folios de la columna "Origen". El renglón viaja en la
 *  lista porque la ventana es donde el encargado indica a quién se le
 *  gestionó (o compró), campo por campo. */
function requisicionesDelMaterial(
  ordenes: OrdenConsolidacion[],
  materialId: number,
): RequisicionDelMaterial[] {
  return ordenes
    .filter((orden) => {
      const renglon = orden.items.find((r) => r.material.id === materialId);
      if (!renglon) return false;
      // No mostrar requisiciones ya resueltas de este material: si el renglón
      // ya entró al inventario, o ya se gestionó/compró todo lo pedido, no
      // queda nada por hacer en esta ventana (ni en Gestión ni en Compras).
      const gestionadas = Math.min(Math.max(renglon.cantidadGestionada || 0, 0), renglon.cantidad);
      const compradas = Math.min(Math.max(renglon.cantidadComprada || 0, 0), renglon.cantidad - gestionadas);
      return orden.estado === "Aprobada" && !renglon.inventariado && gestionadas + compradas < renglon.cantidad;
    })
    .map((orden) => {
      const renglon = orden.items.find((r) => r.material.id === materialId)!;
      // Contadores del renglón, recortados al propio renglón: son los que
      // alimentan el campo de ESTE solicitante en la ventana y dicen hasta
      // cuánto puede aceptar (la cantidad pedida menos el otro contador).
      const gestionadas = Math.min(Math.max(renglon.cantidadGestionada || 0, 0), renglon.cantidad);
      const compradas = Math.min(Math.max(renglon.cantidadComprada || 0, 0), renglon.cantidad - gestionadas);
      // Las mismas reglas que actualizarConteoRenglon(): solo lo de una
      // requisición aprobada se puede mover, y un material ya inventariado
      // queda congelado. Si no, se pasa el motivo para que la ventana lo diga
      // en vez de mostrar un campo que no sirve.
      const bloqueo =
        orden.estado !== "Aprobada"
          ? "Requisición aún no aprobada"
          : renglon.inventariado
            ? "Material ya en inventario"
            : null;
      return {
        id: orden.id,
        folio: orden.folio,
        fecha: fecha(orden.fecha),
        // Se calcula con TODOS los renglones de la requisición (no solo los
        // de este material), igual que en la lista de requisiciones.
        estado: estadoVisibleDe(orden.estado, orden.items),
        solicitante: orden.solicitante.nombre,
        cantidad: renglon.cantidad,
        unidad: etiquetaUnidad(renglon.unidad || renglon.material.unidad),
        lineaId: renglon.id,
        gestionadas,
        compradas,
        bloqueo,
      };
    });
}

export default function TablaConsolidacion({
  grupos,
  campo,
  soloFaltante = false,
}: {
  grupos: GrupoConsolidado[];
  /** Qué contador registra este módulo: el de Gestión ("Cantidad gestionada")
   *  o el de Compras ("Cantidad comprada"). No es una columna de la tabla
   *  (la tabla ya no lleva conteo): es el nombre que usa la ventana de
   *  requisiciones para el campo de cada solicitante. */
  campo: "gestionada" | "comprada";
  /** ¿La columna de cantidad muestra SOLO lo que falta por resolver? Es lo que
   *  pide Compras en su filtro "Pendientes de compra": ahí lo que importa es
   *  cuánto queda por comprar, no lo que ya se gestionó o compró. Con los
   *  filtros "Entregados" y "Todos" se apaga y la columna vuelve a mostrar la
   *  cantidad total pedida, que es lo que sirve para consultar. */
  soloFaltante?: boolean;
}) {
  if (!grupos.length) return null;

  const tituloCantidad = campo === "comprada" ? "Cantidad comprada" : "Cantidad gestionada";

  // La consolidación ya no se separa por proveedor: es UNA sola lista con
  // todos los materiales. Se juntan los grupos que lleguen (en la práctica
  // es uno) para que la tabla sea única.
  const items = grupos.flatMap((grupo) => grupo.items);
  const ordenes = [
    ...new Map(grupos.flatMap((grupo) => grupo.ordenes).map((orden) => [orden.id, orden])).values(),
  ].sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
  const totalUnidades = grupos.reduce((suma, grupo) => suma + grupo.unidades, 0);

  if (!items.length) return null;

  return (
    <section className="tarjeta mb-4 overflow-hidden consolidacion-grupo">
      <div className="p-4 border-b border-borde">
        <div className="flex items-start gap-3 flex-wrap">
          <div>
            <p className="text-sm text-tinta2 mt-0.5">
              {ordenes.length} requisición(es) · {items.length} material(es) distinto(s) ·{" "}
              {totalUnidades.toLocaleString("es-HN")} unidad(es)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap mt-3 text-xs text-tinta2">
          <span>Requisiciones incluidas:</span>
          {ordenes.map((orden) => (
            <Link
              key={orden.id}
              href={`/ordenes/${orden.id}`}
              className="font-mono text-verde hover:underline"
            >
              {orden.folio}
            </Link>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        {/* Diez columnas: la de conteo ya no existe, así que sobra el
            ancho que ocupaba. Se deja redondo para que no salga scroll
            de más en pantallas comunes. */}
        <table className="w-full tabla" style={{ minWidth: 1140 }}>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Imagen</th>
              <th>Código</th>
              <th>Material</th>
              <th>Categoría</th>
              <th>Proveedor</th>
              <th>Unidad</th>
              <th className="text-right">
                {soloFaltante ? "Cantidad por comprar" : "Cantidad consolidada"}
              </th>
              <th>Origen</th>
              {/* Columna solo en pantalla: en papel no hay botones que
                  presionar, y la lista se ve en los folios de Origen. */}
              <th className="no-imprimir">Requisiciones</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const folios = [...item.folios];
              const requisiciones = requisicionesDelMaterial(ordenes, item.material.id);
              return (
                <tr key={item.material.id}>
                  <td className="whitespace-nowrap">{fecha(item.fecha)}</td>
                  <td>
                    <ImagenMaterial
                      src={item.material.imagenUrl}
                      alt={item.material.nombre}
                      className="h-10 w-10"
                    />
                  </td>
                  <td className="font-mono whitespace-nowrap">{item.material.codigo}</td>
                  <td className="[overflow-wrap:anywhere]">
                    <strong>{item.material.nombre}</strong>
                  </td>
                  <td className="[overflow-wrap:anywhere]">{item.material.categoria}</td>
                  {/* Un material puede venir de varios proveedores: se
                      muestran todos los que lo aportan. */}
                  <td className="[overflow-wrap:anywhere]">
                    {item.proveedores.length ? (
                      item.proveedores.map((p, i) => (
                        <span key={p.id}>
                          {i > 0 && <span className="text-tinta2"> · </span>}
                          {p.nombre}
                        </span>
                      ))
                    ) : (
                      <span className="text-tinta2">Sin proveedor</span>
                    )}
                  </td>
                  <td>{unidadesDe(item.unidades)}</td>
                  {/* La cifra grande es lo total; debajo, en qué estado
                      del ciclo está cada unidad de eso (gestionado,
                      comprado o todavía en proceso). Sin
                      whitespace-nowrap a propósito: el desglose es texto
                      largo y tiene que poder envolverse dentro de la
                      columna. */}
                  <td className="text-right font-semibold">
                    {soloFaltante ? (
                      <>
                        {/* Lo que FALTA por resolver: es la cifra que le toca
                            comprar a este módulo. El desglose sale vaciado de
                            lo ya resuelto para que su suma dé exactamente lo
                            mismo que la cifra grande. */}
                        {numero(pendientesDe(item.cantidades))}
                        <DesgloseCantidades
                          cantidades={pendientesDeCiclo(item.cantidades)}
                          className="mt-0.5"
                        />
                        {item.cantidades.Gestionado + item.cantidades.Entregado > 0 && (
                          <div className="text-xs font-normal text-tinta2 mt-0.5">
                            {[
                              item.cantidades.Gestionado > 0
                                ? `${numero(item.cantidades.Gestionado)} ya gestionada(s)`
                                : "",
                              item.cantidades.Entregado > 0
                                ? `${numero(item.cantidades.Entregado)} ya comprada(s)`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {numero(item.cantidad)}
                        <DesgloseCantidades cantidades={item.cantidades} className="mt-0.5" />
                      </>
                    )}
                  </td>
                  <td>
                    {folios.length > 1 ? (
                      <span className="etiqueta et-pendiente">En {folios.length} requisiciones</span>
                    ) : (
                      <span className="font-mono text-xs">{folios.join(", ")}</span>
                    )}
                    {folios.length > 1 && (
                      <div className="text-xs text-tinta2 font-mono mt-1">{folios.join(", ")}</div>
                    )}
                  </td>
                  <td className="no-imprimir">
                    <BotonRequisicionesMaterial
                      material={{ nombre: item.material.nombre, codigo: item.material.codigo }}
                      requisiciones={requisiciones}
                      campo={campo}
                      titulo={tituloCantidad}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
