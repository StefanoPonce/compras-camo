import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puede, puedeVerModulo } from "@/lib/permisos";
import FormularioEditarUsuario from "./formulario-editar";

export default async function EditarUsuario({ params }: { params: { id: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "usuarios")) redirect("/usuarios");
  if (!puede(sesion.user.rol, "usuarios.gestionar", sesion.user.modulosPermitidos)) redirect("/usuarios");

  const [u, roles] = await Promise.all([
    prisma.usuario.findUniqueOrThrow({ where: { id: Number(params.id) } }),
    prisma.rol.findMany({
      orderBy: { nombre: "asc" },
      select: { clave: true, nombre: true, modulos: true },
    }),
  ]);

  return (
    <div className="max-w-2xl">
      <h2 className="text-xl font-sora font-semibold mb-4">Editar usuario</h2>
      <p className="text-tinta2 text-sm mb-4">
        Deja la contraseña en blanco si no quieres cambiarla. La cuenta de acceso también se puede corregir.
      </p>
      <FormularioEditarUsuario u={u} roles={roles} />
    </div>
  );
}
