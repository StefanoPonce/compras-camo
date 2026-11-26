import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puede, puedeVerModulo, inventarioPropio } from "@/lib/permisos";
import { materialesSolicitadosPor, filtroMaterialesPropios } from "@/lib/materiales-solicitados";
import FormularioDescargo from "./formulario-descargo";

function fechaHora(d: Date) {
  return new Date(d).toLocaleString("es-HN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export default async function Inventario({ searchParams }: { searchParams: { material?: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "inventario")) redirect("/");
  if (!puede(sesion.user.rol, "inventario.descargar")) redirect("/");

  const materialInicial = searchParams.material ? Number(searchParams.material) : undefined;

  // El responsable de solicitar solo ve SU inventario: los materiales de sus
  // requisiciones (solicitados y recibidos). Todo lo demás es bodega de la
  // fundación y no le toca.
  const soloPropio = inventarioPropio(sesion.user.rol);
  const uid = Number(sesion.user.id);
  const propios = soloPropio ? await materialesSolicitadosPor(uid) : null;
  const filtroPropios = filtroMaterialesPropios(propios);

  // Solo se lista el catálogo que sirve para elegir en el formulario; la
  // vista de existencias vive en el módulo de Materiales.
  const [materiales, descargos] = await Promise.all([
    prisma.material.findMany({
      where: { activo: true, ...filtroPropios },
      orderBy: { codigo: "asc" },
    }),
    // Cada quien ve solo SUS descargos: el registro es personal y los demás
    // movimientos de bodega le corresponderían a quien los hizo.
    prisma.descargoInventario.findMany({
      where: { usuarioId: uid },
      include: { material: true },
      orderBy: { fecha: "desc" },
      take: 50,
    }),
  ]);

  return (
    <>
      <div className="flex items-start gap-3 flex-wrap mb-4">
        <div>
          <h2 className="text-xl font-sora font-semibold">Descargo de inventario</h2>
          <p className="text-tinta2 text-sm mt-1 max-w-[62ch]">
            {soloPropio
              ? "Salida de bodega de tus propias requisiciones: solo aparecen los materiales que tú solicitaste (pendientes o ya recibidos)."
              : "Salida de productos de bodega: resta la existencia de un material y deja registrado quién lo hizo, cuánto se llevó y para qué."}
          </p>
        </div>
      </div>

      <FormularioDescargo
        materiales={materiales.map((m) => ({
          id: m.id, codigo: m.codigo, nombre: m.nombre, unidad: m.unidad, existencia: m.existencia,
        }))}
        inicial={materialInicial}
        textoVacio={
          soloPropio
            ? "Todavía no tienes materiales: cuando envíes una requisición aparecerán aquí para poder descargarlos."
            : "No hay materiales en el catálogo todavía."
        }
      />

      <h3 className="text-base font-sora font-semibold mb-2.5">Mis descargos</h3>
      {descargos.length ? (
        <div className="tarjeta overflow-x-auto">
          <table className="w-full tabla" style={{ minWidth: 620 }}>
            <thead>
              <tr>
                <th>Fecha y hora</th>
                <th>Material</th>
                <th className="text-right">Cantidad</th>
                <th className="text-right">Existencia</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {descargos.map((d) => (
                <tr key={d.id}>
                  <td className="font-mono whitespace-nowrap">{fechaHora(d.fecha)}</td>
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
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="tarjeta p-10 text-center text-tinta2">
          Todavía no has registrado descargos.
        </div>
      )}
    </>
  );
}
