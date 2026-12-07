// Le enseña a TypeScript que session.user trae usuario, rol y área (gerencia),
// además de los campos normales de NextAuth.
import { DefaultSession } from "next-auth";
import type { Modulo, Rol } from "@/lib/permisos";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      usuario: string;
      rol: Rol;
      /** Nombre visible del rol (roles.nombre). Puede renombrarse sin cambiar
       *  la clave ni los permisos. */
      rolNombre: string;
      /** Gerencia asignada al usuario (valor de src/lib/dependencias.ts).
       *  null cuando el administrador no le ha puesto un área todavía. */
      area: string | null;
      modulosPermitidos: Modulo[];
      /** ¿Puede ver el campo "Proveedor" al crear o editar una requisición?
       *  Viene de src/lib/permisos.ts → veCampoProveedor(). */
      veCampoProveedor: boolean;
    } & DefaultSession["user"];
  }
  interface User {
    usuario: string;
    rol: Rol;
    rolNombre: string;
    area: string | null;
    modulosPermitidos: Modulo[];
    veCampoProveedor: boolean;
    sesionToken: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    usuario: string;
    rol: Rol;
    rolNombre?: string;
    area?: string | null;
    modulosPermitidos?: string[];
    veCampoProveedor?: boolean;
    sesionToken?: string;
  }
}
