-- Catálogo de roles administrable desde Usuarios → Roles.
-- Ejecutar con:
--   npx prisma db execute --file prisma/migracion-roles-personalizados.sql --schema prisma/schema.prisma
--
-- Qué hace:
--   1. Crea la tabla roles.
--   2. Siembra los 5 roles actuales (mismos módulos por defecto de permisos.ts).
--   3. Pasa usuarios.rol de enum a texto y lo enlaza con roles.clave.
--   4. Expande los usuarios que tenían "__rol__" a la lista explícita de módulos
--      de su rol (así el rol solo es la plantilla inicial).
--   5. Elimina el enum "Rol", que ya no se usa.
--
-- Es idempotente: se puede volver a ejecutar sin romper nada.

-- 1) Tabla de roles
CREATE TABLE IF NOT EXISTS roles (
  clave       text PRIMARY KEY,
  nombre      text NOT NULL,
  modulos     text[] NOT NULL DEFAULT ARRAY[]::text[],
  "esSistema" boolean NOT NULL DEFAULT false,
  "creadoEn"  timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2) Roles del sistema (mismos valores que MODULOS_POR_ROL en src/lib/permisos.ts)
INSERT INTO roles (clave, nombre, modulos, "esSistema") VALUES
  ('administrador', 'Administrador',
   ARRAY['panel','ordenes','proveedores','materiales','gestion','compras','inventario','reportes','bitacora','usuarios'], true),
  ('sub_administrador', 'Responsable de compras',
   ARRAY['panel','ordenes','proveedores','materiales','gestion','compras','inventario','reportes'], true),
  ('jefe_inmediato', 'Jefe inmediato',
   ARRAY['panel','ordenes','proveedores','materiales','gestion','compras','reportes'], true),
  ('responsable_gestion', 'Responsable de gestión',
   ARRAY['panel','ordenes','gestion','compras','inventario','reportes'], true),
  ('responsable_solicitante', 'Responsable de solicitar',
   ARRAY['panel','ordenes','proveedores','materiales','inventario'], true)
ON CONFLICT (clave) DO NOTHING;

-- 3) usuarios.rol: enum -> texto
ALTER TABLE usuarios ALTER COLUMN rol DROP DEFAULT;
ALTER TABLE usuarios ALTER COLUMN rol TYPE text USING rol::text;
ALTER TABLE usuarios ALTER COLUMN rol SET DEFAULT 'responsable_solicitante';

-- 4) Cada usuario que heredaba "__rol__" recibe la lista explícita de su rol.
UPDATE usuarios u
SET "modulosPermitidos" = r.modulos
FROM roles r
WHERE u.rol = r.clave
  AND u."modulosPermitidos" = ARRAY['__rol__'];

-- 5) Enlace con el catálogo (bloquea borrar un rol que tenga usuarios)
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_fkey;
ALTER TABLE usuarios
  ADD CONSTRAINT usuarios_rol_fkey
  FOREIGN KEY (rol) REFERENCES roles(clave)
  ON UPDATE CASCADE ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS usuarios_rol_idx ON usuarios(rol);

-- 6) El enum viejo ya no lo usa nadie
DROP TYPE IF EXISTS "Rol";
