import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puede, puedeVerModulo } from "@/lib/permisos";
import { textoPrograma } from "@/lib/programas";
import { textoDependencia } from "@/lib/dependencias";
import { alcanceRequisiciones, areaDe, veTodasLasAreas } from "@/lib/alcance-area";
import { CLASE_COMPRA, CLASE_ESTADO, ETIQUETAS_COMPRA, estadoCompraDe, estadoVisibleDe } from "@/lib/estado-gestion";

function fecha(d: Date) {
  return new Date(d).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" });
}

type EstadoOrden = "Borrador" | "Pendiente" | "Aprobada" | "Rechazada" | "Recibida";

export default async function Ordenes({ searchParams }: { searchParams: { estado?: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "ordenes")) redirect("/");
  const veTodas = puede(sesion.user.rol, "ordenes.verTodas", sesion.user.modulosPermitidos);
  // Quien solo ve sus propias requisiciones siempre es el mismo solicitante en
  // cada renglón: para ese rol la columna no aporta nada y se oculta.
  const muestraSolicitante = sesion.user.rol !== "responsable_solicitante";
  const uid = Number(sesion!.user.id);
  const filtro = searchParams.estado || "";

  // Qué le corresponde ver a ESTE usuario: todas las áreas (administración y
  // gestión), las de su gerencia (jefe inmediato) o solo las suyas.
  const alcance = alcanceRequisiciones({ id: uid, rol: sesion.user.rol, area: sesion.user.area, modulosPermitidos: sesion.user.modulosPermitidos });
  const areaPropia = areaDe(sesion.user);
  // Un jefe de área (o cualquier rol limitado por área) solo revisa lo de su
  // gerencia: conviene decirlo en la cabecera para que no busque en vano.
  const veSoloSuArea =
    veTodas && !veTodasLasAreas(sesion.user.rol) && areaPropia !== "";
  const incluyeColumnaDependencia = veTodas;

  const ordenes = await prisma.ordenCompra.findMany({
    where: {
      ...alcance,
      // Un borrador es un trabajo a medias personal: aunque el rol vea todas
      // las requisiciones, los borradores ajenos no le aparecen. El filtro de
      // estado los muestra solo si se piden explícitamente y son del usuario.
      OR: [{ estado: { not: "Borrador" } }, { solicitanteId: uid }],
      ...(filtro ? { estado: filtro as EstadoOrden } : {}),
    },
    include: { proveedor: true, solicitante: true, items: true },
    orderBy: { fecha: "desc" },
  });

  const filtros: { valor: EstadoOrden | ""; etiqueta: string }[] = [
    { valor: "", etiqueta: "Todas" },
    { valor: "Borrador", etiqueta: "Borradores" },
    { valor: "Pendiente", etiqueta: "Pendientes" },
    { valor: "Aprobada", etiqueta: "Aprobadas" },
    { valor: "Rechazada", etiqueta: "Rechazadas" },
  ];

  // El programa ahora es de cada renglón, así que una requisición puede llevar
  // materiales de varios. Se listan los distintos: el primero con su nombre
  // completo y, si hay más, cuántos sobran.
  const programasDe = (items: { programa: string | null }[]) => {
    const distintos = [...new Set(items.map((it) => it.programa).filter((p): p is string => Boolean(p)))];
    if (distintos.length === 0) return { texto: "-", completo: false };
    const primero = textoPrograma(distintos[0]);
    return {
      texto: distintos.length === 1 ? primero : primero + " +" + (distintos.length - 1) + " más",
      completo: distintos.length === 1,
    };
  };

  return (
    <>
      <div className="flex items-start gap-3 flex-wrap mb-4">
        <div>
          <h2 className="text-xl font-sora font-semibold">Requisiciones</h2>
          <p className="text-tinta2 text-sm mt-1 max-w-[62ch]">
            {veSoloSuArea
              ? `Solo ves las requisiciones de tu área: ${textoDependencia(areaPropia)}. Aprueba o rechaza las que estén pendientes.`
              : veTodas
              ? "Revisa, aprueba o rechaza las requisiciones. Al marcar una requisición como recibida se suma la cantidad al inventario."
              : "Aquí aparecen las requisiciones que tú has solicitado y en qué estado van."}
          </p>
        </div>
        <div className="ml-auto"><Link href="/ordenes/nueva" className="btn">Nueva requisición</Link></div>
      </div>

      <div className="flex gap-2 flex-wrap mb-4">
        {filtros.map((f) => (
          <Link
            key={f.valor || "todas"}
            href={f.valor ? `/ordenes?estado=${f.valor}` : "/ordenes"}
            className={"btn-chico " + (filtro === f.valor ? "btn" : "btn-secundario")}
          >
            {f.etiqueta}
          </Link>
        ))}
      </div>

      {ordenes.length ? (
        <div className="tarjeta overflow-x-auto">
          <table className="w-full tabla" style={{ minWidth: incluyeColumnaDependencia ? 900 : 780 }}>
            <thead><tr><th>Folio</th><th>Fecha</th><th>Programa</th><th>Proveedor</th>{muestraSolicitante && <th>Solicitante</th>}{incluyeColumnaDependencia && <th>Dependencia</th>}<th>Estado</th><th>Estado de compra</th><th></th></tr></thead>
            <tbody>
              {ordenes.map((o) => {
                const programas = programasDe(o.items);
                // Estado de compra: el ciclo de sus materiales (En proceso
                // de gestión · gestionado · en proceso de compra ·
                // comprado · gestionado y comprado), con la misma regla que
                // las filas de Gestión y Compras y que el detalle. Pero SOLO
                // si ya fue aprobada: antes dice "Sin aprobar", porque nadie
                // la ha tomado.
                const estadoCompra = estadoCompraDe(o.estado, o.items);
                // Píldora del estado de la requisición: se calcula con sus
                // renglones ("Pendiente a recibir" / "Recibido") en vez de
                // leer la columna guardada.
                const estadoVisible = estadoVisibleDe(o.estado, o.items);
                return (
                <tr key={o.id}>
                  <td className="font-mono">{o.folio}</td>
                  <td>{fecha(o.fecha)}<div className="text-xs text-tinta2">{o.items.length} material(es)</div></td>
                  <td>
                    {programas.texto}
                    {!programas.completo && programas.texto !== "-" && (
                      <div className="text-xs text-tinta2">varios programas</div>
                    )}
                  </td>
                  {/* Un borrador puede no tener proveedor todavía: se elige al enviar. */}
                  <td>{o.proveedor?.nombre || "—"}</td>
                  {muestraSolicitante && <td>{o.solicitante.nombre}</td>}
                  {/* La gerencia de la que viene la requisición: es lo que usa
                      el jefe inmediato para saber si le corresponde. */}
                  {incluyeColumnaDependencia && (
                    <td className="whitespace-nowrap">{textoDependencia(o.dependencia) || "—"}</td>
                  )}
                  <td><span className={"etiqueta " + CLASE_ESTADO[estadoVisible]}>{estadoVisible}</span></td>
                  {/* Estado de compra de la requisición: lo marcan Gestión
                      y Compras, pero solo desde que la aprueban; antes dice
                      "Sin aprobar". Si terminó con material de los DOS,
                      dice "Gestionado y Comprado". */}
                  <td>
                    <span className={"etiqueta " + CLASE_COMPRA[estadoCompra]}>
                      {ETIQUETAS_COMPRA[estadoCompra]}
                    </span>
                  </td>
                  <td>
                    {o.estado === "Borrador" ? (
                      // En un borrador lo que interesa es retomarlo, no verlo.
                      <Link href={`/ordenes/${o.id}/editar`} className="btn-secundario btn-chico">
                        Continuar editando
                      </Link>
                    ) : (
                      <Link href={`/ordenes/${o.id}`} className="btn-secundario btn-chico">Ver</Link>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="tarjeta p-10 text-center text-tinta2">No hay requisiciones con ese filtro.</div>
      )}
    </>
  );
}
