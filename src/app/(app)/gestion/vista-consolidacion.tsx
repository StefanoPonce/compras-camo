import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import {
  FILTROS_CONSOLIDACION,
  normalizarFiltroConsolidacion,
  obtenerConsolidacion,
  soloPendientes,
} from "@/lib/consolidacion";
import { puede, puedeVerModulo } from "@/lib/permisos";
import BotonExportarExcel from "../boton-exportar-excel";
import BotonExportarPdf from "../boton-exportar-pdf";
import BotonPdf from "../boton-pdf";
import EncabezadoImpresion from "../encabezado-impresion";
import TablaConsolidacion from "./tabla-consolidacion";

function numero(n: number) {
  return n.toLocaleString("es-HN");
}

function Indicador({ valor, texto }: { valor: string | number; texto: string }) {
  return (
    <div className="tarjeta p-4">
      <div className="font-sora text-2xl font-semibold">{valor}</div>
      <div className="text-sm text-tinta2 mt-1">{texto}</div>
    </div>
  );
}

/** Vista de consolidación de compras. Es lo que se ve al entrar al módulo
 *  Gestión: los datos se muestran de una vez, sin menús intermedios. */
export default async function VistaConsolidacion({
  searchParams,
}: {
  searchParams: { estado?: string; q?: string };
}) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) redirect("/login");
  if (!puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "gestion")) redirect("/");
  if (!puede(sesion.user.rol, "consolidacion.ver", sesion.user.modulosPermitidos)) redirect("/");

  const filtro = normalizarFiltroConsolidacion(searchParams.estado);
  const q = searchParams.q || "";
  const { grupos } = await obtenerConsolidacion({ filtro, q });

  // Los materiales que ya quedaron 100% gestionados o comprados se van de la
  // vista: no queda nada que anotar en ellos. Es la regla que comparten los dos
  // módulos (soloPendientes), así que Gestión y Compras dicen lo mismo.
  const visibles = soloPendientes(grupos);
  // …y las requisiciones del encabezado quedan siendo solo las que todavía
  // aportan material visible.
  const ordenesVisibles = [
    ...new Map(visibles.flatMap((grupo) => grupo.ordenes).map((orden) => [orden.id, orden])).values(),
  ];

  const unidadesGeneral = visibles.reduce((suma, grupo) => suma + grupo.unidades, 0);
  const nombreFiltro = FILTROS_CONSOLIDACION.find((opcion) => opcion.valor === filtro)?.etiqueta || "Aprobadas";
  const exportarParams = new URLSearchParams({ estado: filtro });
  if (q.trim()) exportarParams.set("q", q.trim());
  const exportarHref = `/gestion/exportar?${exportarParams.toString()}`;
  // Mismos filtros para el PDF: lo que se ve en pantalla es lo que se baja.
  const exportarPdfHref = `/gestion/exportar-pdf?${exportarParams.toString()}`;

  return (
    <>
      {/* Encabezado impreso: banner de CAMO (el mismo de /reportes), con el
          título del reporte, con qué filtros se armó y quién lo generó. Solo
          se ve al imprimir o guardar como PDF. */}
      <EncabezadoImpresion
        titulo="Consolidación de compras"
        descripcion={`Requisiciones ${nombreFiltro.toLowerCase()}`}
        usuario={sesion.user.name || sesion.user.usuario}
      />

      <div className="flex items-start gap-3 flex-wrap mb-4 no-imprimir">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-verde mb-1">Módulo de gestión</div>
          <h2 className="text-xl font-sora font-semibold">Consolidación de compras</h2>
          <p className="text-tinta2 text-sm mt-1 max-w-[68ch]">
            Reúne las requisiciones aprobadas en una sola lista para revisar y preparar una compra consolidada. La
            columna <strong className="text-tinta">Cantidad consolidada</strong> muestra cuánto se pidió de cada
            material y en qué estado está; si el mismo material viene de varios proveedores, aparece una sola vez con
            todos ellos en la columna <strong className="text-tinta">Proveedor</strong>. Para anotar cuántas unidades
            ya se resolvieron, el botón <strong className="text-tinta">Ver requisiciones</strong> de cada fila abre la
            lista de quién lo pidió y allí decides cuántas unidades se le gestionaron a cada solicitante: las que
            dejes sin gestionar pasan al módulo Compras. Esta vista no modifica ni elimina las requisiciones
            originales.
          </p>
        </div>
        <div className="ml-auto self-center flex gap-2 flex-wrap">
          {/* Mismo orden y mismos botones que el módulo de Materiales. */}
          <BotonExportarExcel href={exportarHref} />
          <BotonExportarPdf href={exportarPdfHref} />
          <BotonPdf texto="Imprimir" />
        </div>
      </div>

      <form className="flex gap-2 flex-wrap items-center mb-6 no-imprimir" action="/gestion">
        <input
          className="campo-input max-w-xs"
          type="search"
          name="q"
          placeholder="Buscar folio, proveedor o material"
          defaultValue={q}
        />
        <input type="hidden" name="estado" value={filtro} />
        {q && <Link href={`/gestion?estado=${filtro}`} className="btn-secundario">Limpiar</Link>}
      </form>

      <div
        className="grid gap-3.5 mb-6 no-imprimir"
        style={{ gridTemplateColumns: "repeat(auto-fit, minmax(175px,1fr))" }}
      >
        <Indicador valor={ordenesVisibles.length} texto="Requisiciones a consolidar" />
        <Indicador valor={numero(unidadesGeneral)} texto="Unidades consolidadas" />
      </div>

      <div className="tarjeta p-3.5 mb-4 text-sm text-tinta2 no-imprimir">
        <strong className="text-tinta">Cómo se consolida:</strong> se suman las cantidades del mismo material cuando
        existen en varias requisiciones, sin importar el proveedor, de modo que en una sola fila ves cuánto se pidió
        en total. El proveedor (o proveedores) de cada material se muestra en su propia columna.
      </div>

      {visibles.length ? (
        <TablaConsolidacion grupos={visibles} campo="gestionada" />
      ) : (
        <div className="tarjeta p-10 text-center text-tinta2">
          {grupos.length ? (
            <>
              No queda material pendiente de gestionar con este filtro. Los materiales ya gestionados o comprados
              desaparecen de esta vista.
            </>
          ) : (
            <>
              No hay requisiciones{" "}
              {filtro === "aprobadas"
                ? "aprobadas"
                : filtro === "pendientes"
                  ? "pendientes"
                  : "pendientes o aprobadas"}{" "}
              para consolidar con este filtro.
            </>
          )}
        </div>
      )}
    </>
  );
}
