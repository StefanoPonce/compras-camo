import { redirect } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puede, puedeVerModulo } from "@/lib/permisos";
import FormularioEditarRol from "./formulario-editar-rol";

export default async function EditarRol({ params }: { params: { clave: string } }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion || !puedeVerModulo(sesion.user.rol, sesion.user.modulosPermitidos, "usuarios")) redirect("/");
  if (!puede(sesion.user.rol, "usuarios.gestionar", sesion.user.modulosPermitidos)) redirect("/");

  const rol = await prisma.rol.findUnique({ where: { clave: params.clave } });
  if (!rol) redirect("/usuarios/roles");

  return (
    <div className="max-w-2xl">
      <div className="mb-4">
        <Link href="/usuarios/roles" className="text-sm text-tinta2 hover:text-tinta">← Volver a Roles</Link>
      </div>
      <h2 className="text-xl font-sora font-semibold mb-4">Editar rol</h2>
      <FormularioEditarRol
        rol={{ clave: rol.clave, nombre: rol.nombre, modulos: rol.modulos, esSistema: rol.esSistema }}
      />
    </div>
  );
}
