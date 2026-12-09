import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { puede, puedeVerModulo, inventarioPropio, nombreRol } from "@/lib/permisos";
import FormularioDescargo from "./formulario-descargo";
import FiltroGerenciaInventario from "./filtro-gerencia-inventario";
import BotonExportarPdf from "../boton-exportar-pdf";
import BotonExportarExcel from "../boton-exportar-excel";
import BotonPdf from "../boton-pdf";
import EncabezadoImpresion from "../encabezado-impresion";
import { fechaHoraHN } from "@/lib/fechas";
import { textoDependencia, SIN_AREA_ASIGNADA } from "@/lib/dependencias";

export default async function Inventario({ searchParams }: { searchParams: { material?: string; gerencia?: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "inventario")) redirect("/");
  if (!puede(sesion.user.rol, "inventario.descargar", sesion.user.modulosPermitidos)) redirect("/");

  const materialInicial = searchParams.material ? Number(searchParams.material) : undefined;
  const filtroGerencia = searchParams.gerencia;

  // El responsable de solicitar solo ve SU inventario: los materiales de sus
  // requisiciones (solicitados y recibidos). Todo lo demás es bodega de la
  // fundación y no le toca.
  const soloPropio = inventarioPropio(sesion.user.rol);
  const esAdmin = sesion.user.rol === "administrador";
  const uid = Number(sesion.user.id);

  // El catálogo muestra TODOS los materiales con existencia, sin importar
  // quién los solicitó. Los materiales sin existencia no aparecen.
  const [materialesPedidos, descargos] = await Promise.all([
    prisma.material.findMany({
      where: { activo: true, existencia: { gt: 0 } },
      orderBy: { codigo: "asc" },
    }),
    // El administrador ve TODO el historial de descargos de la fundación;
    // cualquier otro usuario solo ve los suyos propios.
    prisma.descargoInventario.findMany({
      where: esAdmin
        ? filtroGerencia
          ? filtroGerencia === SIN_AREA_ASIGNADA
            ? { usuario: { area: null } }
            : { usuario: { area: filtroGerencia } }
          : {}
        : { usuarioId: uid },
      include: {
        material: true,
        ...(esAdmin
          ? { usuario: { select: { nombre: true, usuario: true, area: true, rol: true } } }
          : {}),
      },
      orderBy: { fecha: "desc" },
      take: esAdmin ? 100 : 50,
    }),
  ]);

  // El desplegable se muestra en orden alfabético por nombre para encontrar
  // el material rápido, sin importar el código que tenga asignado.
  const materiales = [...materialesPedidos].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" })
  );

  return (
    <>
      {/* Encabezado de impresión: logo de CAMO, título y fecha de generación.
          Solo se ve al imprimir o al guardar como PDF (clase solo-impresion). */}
      <EncabezadoImpresion
        titulo="Descargo de inventario"
        descripcion=""
        usuario={sesion.user.name || sesion.user.usuario || undefined}
      />

      <div className="flex items-start gap-3 flex-wrap mb-4 no-imprimir">
        <div>
          <h2 className="text-xl font-sora font-semibold">Descargo de inventario</h2>
          <p className="text-tinta2 text-sm mt-1 max-w-[62ch] no-imprimir">
            {soloPropio
              ? "Salida de bodega: resta la existencia de un material y deja registrado quién lo hizo, cuánto se llevó y para qué."
              : "Salida de productos de bodega: resta la existencia de un material y deja registrado quién lo hizo, cuánto se llevó y para qué."}
          </p>
        </div>
        <div className="ml-auto flex gap-2 flex-wrap items-center">
          <BotonExportarExcel href="/inventario/exportar" />
          <BotonExportarPdf href="/inventario/exportar-pdf" />
          <BotonPdf texto="Imprimir" />
        </div>
      </div>

      <FormularioDescargo
        materiales={materiales.map((m) => ({
          id: m.id, codigo: m.codigo, nombre: m.nombre, unidad: m.unidad, existencia: m.existencia,
        }))}
        inicial={materialInicial}
        textoVacio="No hay materiales con existencia en el catálogo."
      />

      <h3 className="text-base font-sora font-semibold mb-2.5 no-imprimir">
        {esAdmin ? "Historial de descargos de inventario" : "Mis descargos"}
      </h3>
      {esAdmin && (
        <div className="flex items-end gap-3 flex-wrap mb-3 no-imprimir">
          <div>
            <label htmlFor="filtro-gerencia-inventario" className="block text-xs text-tinta2 mb-1 font-medium">
              Filtrar por gerencia
            </label>
            <FiltroGerenciaInventario valor={filtroGerencia || ""} />
          </div>
          {filtroGerencia && (
            <Link
              href={("/inventario" +
                (searchParams.material ? `?material=${searchParams.material}` : "")) as string}
              className="btn-secundario btn-chico mb-1"
            >
              Quitar filtro
            </Link>
          )}
        </div>
      )}
      {descargos.length ? (
        <div className="tarjeta overflow-x-auto">
          <table className="w-full tabla" style={{ minWidth: esAdmin ? 900 : 620 }}>
            <thead>
              <tr>
                <th>Fecha y hora</th>
                {esAdmin && <th>Usuario</th>}
                {esAdmin && <th>Gerencia</th>}
                <th>Material</th>
                <th className="text-right">Cantidad</th>
                <th className="text-right">Existencia</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {descargos.map((d) => {
                const nombreUsuario = esAdmin
                  ? (d as { usuario: { nombre: string; usuario: string; area: string | null; rol: string } }).usuario
                  : null;
                return (
                  <tr key={d.id}>
                    <td className="font-mono whitespace-nowrap">{fechaHoraHN(d.fecha)}</td>
                    {esAdmin && (
                      <td className="whitespace-nowrap">
                        {nombreUsuario!.nombre} ({nombreRol(nombreUsuario!.rol)})
                      </td>
                    )}
                    {esAdmin && (
                      <td className="whitespace-nowrap text-xs text-tinta2">
                        {nombreUsuario!.area ? textoDependencia(nombreUsuario!.area) : "—"}
                      </td>
                    )}
                    <td>
                      {d.material.nombre}
                      <div className="text-xs text-tinta2 font-mono">{d.material.codigo}</div>
                    </td>
                    <td className="text-right text-rojo font-semibold">-{d.cantidad}</td>
                    <td className="text-right text-tinta2">
                      {d.existenciaAntes} → {d.existenciaDespues}
                    </td>
                    <td>{d.motivo}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="tarjeta p-10 text-center text-tinta2">
          {esAdmin
            ? "Todavía no hay descargos registrados en el sistema."
            : "Todavía no has registrado descargos."}
        </div>
      )}
    </>
  );
}
