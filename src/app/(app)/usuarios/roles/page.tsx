import { redirect } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puede, puedeVerModulo, MODULOS } from "@/lib/permisos";
import TabsUsuarios from "../tabs";
import FormularioCrearRol from "./formulario-crear-rol";
import BotonEliminarRol from "./boton-eliminar-rol";

export default async function Roles() {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "usuarios")) redirect("/");
  // Los roles reparten accesos: solo el administrador los administra.
  if (!puede(sesion.user.rol, "usuarios.gestionar", sesion.user.modulosPermitidos)) redirect("/");

  const roles = await prisma.rol.findMany({
    orderBy: { nombre: "asc" },
    include: { _count: { select: { usuarios: true } } },
  });

  return (
    <>
      <h2 className="text-xl font-sora font-semibold">Roles</h2>
      <p className="text-tinta2 text-sm mt-1 mb-4 max-w-[62ch]">
        Los roles con los que se da acceso a las cuentas. Cada rol define su nombre y los módulos que
        traerá por defecto; al crear o editar un usuario puedes ajustarlos.
      </p>

      <TabsUsuarios activa="roles" />

      <FormularioCrearRol />

      {roles.length === 0 ? (
        <div className="tarjeta p-10 text-center text-tinta2">
          Todavía no hay roles. Crea el primero con “+ Nuevo rol”.
        </div>
      ) : (
        <div className="tarjeta overflow-x-auto">
          <table className="w-full tabla" style={{ minWidth: 420 }}>
            <thead>
              <tr>
                <th>Rol</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((rol) => {
                const modulos = rol.modulos.filter((m) => MODULOS.some((x) => x.valor === m));
                return (
                  <tr key={rol.clave}>
                    <td>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <strong>{rol.nombre}</strong>
                          <span className="block text-xs text-tinta2 mt-0.5">
                            {rol._count.usuarios} usuario(s) · {modulos.length} módulo(s)
                            {rol.esSistema ? " · rol del sistema" : ""}
                          </span>
                        </div>
                        <div className="whitespace-nowrap">
                          <Link
                            href={`/usuarios/roles/${encodeURIComponent(rol.clave)}/editar`}
                            className="btn-secundario btn-chico"
                          >
                            Editar
                          </Link>{" "}
                          <BotonEliminarRol
                            clave={rol.clave}
                            nombre={rol.nombre}
                            asignados={rol._count.usuarios}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
