# Compras — Fundación CAMO

Sistema de proceso de compras con cinco roles (Administrador, Responsable de
compras, Jefe inmediato, Responsable de gestión y Responsable de
solicitar), catálogo de
proveedores y materiales, órdenes de compra, descargo de inventario y una
bitácora que registra todo lo que hace cada usuario. Hecho con **Next.js 14**,
**Prisma** y **PostgreSQL**.

## Roles y permisos

La matriz vive en un solo archivo: `src/lib/permisos.ts`. Todo el sistema
(menú, páginas y acciones del servidor) consulta esa matriz.

| # | Rol | Función |
|---|-----|---------|
| 1 | **Administrador** | Acceso total: da permisos, resetea contraseñas, crea usuarios, ve bitácora, reportes, proveedores, materiales, órdenes e inventario. |
| 2 | **Responsable de compras** | Genera reportes; realiza, modifica y autoriza órdenes; alimenta la base de datos (crea proveedores e insumos) y descarga inventario. |
| 3 | **Jefe inmediato** | Realiza, modifica y autoriza órdenes, y genera reportes. |
| 4 | **Responsable de gestión** | Consulta todas las requisiciones, entra a Gestión (consolidación), descarga inventario y genera reportes. No autoriza ni recibe. |
| 5 | **Responsable de solicitar** | Realiza requisiciones (órdenes de compra) y descarga de bodega **solo de sus propias requisiciones**. |

El administrador también puede personalizar, por usuario, qué módulos del menú
puede ver cada persona. El panel está disponible al crear o editar un usuario en
**Usuarios y roles**.

En **Usuarios y roles → Roles** el administrador crea, edita y elimina roles. Un rol
guarda su nombre y los módulos que traerá por defecto; al crear o editar un
usuario se precargan esos módulos y se pueden ajustar. Los roles nuevos reciben
sus acciones de los módulos marcados. Un rol que todavía tenga usuarios
asignados no se puede eliminar: primero hay que cambiarlos de rol.

### Quién ve el historial de requisiciones

- **Administrador, Responsable de compras, Jefe inmediato y Responsable de
  gestión** ven **todas** las requisiciones: las lista, las revisa y las
  imprime. (Solo los tres primeros las aprueban.)
- **Responsable de solicitar** ve **solo las requisiciones que él creó**. No
  aparece en su lista ninguna requisición de otro usuario, y tampoco puede
  abrir ni imprimir la hoja de una requisición ajena.

La entrega de los materiales (el botón *Registrar entrega*) la hace el
solicitante de esa requisición o, si no es de él, cualquiera de los roles que
autorizan.

### Inventario propio

- **Responsable de solicitar** solo ve **su** inventario. En el **Panel**, los
  indicadores de materiales y la tabla *Hay que reponer* muestran únicamente
  los materiales de las requisiciones que él envió (lo solicitado y lo ya
  recibido; un borrador todavía no cuenta). En **Descargo de inventario**
  aparecen solo esos materiales, junto con **los descargos que él mismo
  registró**: no ve las salidas que hizo otra persona. El servidor valida el
  descargo, así que tampoco se puede restar existencia de un material ajeno
  enviando el formulario a mano.
- Los demás roles (Administrador, Responsable de compras, Jefe inmediato y
  Responsable de gestión) ven el inventario completo de la fundación.
- El catálogo de **Materiales** sigue siendo el mismo para todos; lo que se
  limita por usuario es el módulo de inventario.

## 1. Requisitos

- [Node.js](https://nodejs.org) versión 18 o superior
- [PostgreSQL](https://www.postgresql.org/download/) instalado y corriendo
  (localmente o en un servicio como Supabase)
- Visual Studio Code (o el editor que prefieras)

## 2. Abrir el proyecto

1. Descomprime `compras-camo.zip`.
2. Abre la carpeta `compras-camo` en Visual Studio Code (`Archivo → Abrir carpeta…`).
3. Abre una terminal integrada (`Terminal → Nueva terminal`).

## 3. Instalar las dependencias

```bash
npm install
```

## 4. Configurar la base de datos

1. Copia el archivo de ejemplo:

   ```bash
   cp .env.example .env
   ```

2. Abre `.env` y reemplaza `DATABASE_URL` con la conexión real a tu base
   PostgreSQL, por ejemplo:

   ```
   DATABASE_URL="postgresql://postgres:tu_clave@localhost:5432/compras_camo"
   ```

   Si vas a usar **Supabase**, copia la cadena de conexión desde
   *Project Settings → Database → Connection string* de tu proyecto.

3. Genera una clave para `NEXTAUTH_SECRET` y pégala en `.env`:

   ```bash
   openssl rand -base64 32
   ```

   (En Windows sin `openssl`, puedes usar cualquier cadena aleatoria larga,
   por ejemplo generada en https://generate-secret.vercel.app/32.)

4. Crea las tablas en la base de datos a partir del esquema de Prisma:

   ```bash
   npx prisma migrate dev --name inicial
   ```

5. Si actualizas una base que ya existe, agrega la columna de módulos por usuario
   una sola vez:

   ```bash
   npx prisma db execute --file prisma/migracion-modulos-usuario.sql --schema prisma/schema.prisma
   ```

   Y si vienes de una versión que todavía manejaba precios, aplica también la
   migración que los deja de usar:

   ```bash
   npx prisma db execute --file prisma/migracion-sin-precios.sql --schema prisma/schema.prisma
   ```

   Esa migración **no borra** las columnas `precio`, `total` ni `precioUltimo`:
   solo les pone un valor por defecto y el sistema deja de leerlas y escribirlas,
   por si hay que volver atrás. La fundación maneja los precios por fuera del
   sistema.

   Y si vienes de una versión donde el programa era de toda la requisición:

   ```bash
   npx prisma db execute --file prisma/migracion-programa-por-renglon.sql --schema prisma/schema.prisma
   ```

   Esa mueve el programa a cada renglón y agrega los adjuntos. Traspasa el
   programa que ya tenían las requisiciones viejas a sus renglones, así que no
   se pierde nada.

   Y para quitarle al material la familia y la variante (la presentación ya va
   dentro del nombre):

   ```bash
   npx prisma db execute --file prisma/migracion-sin-familia-variante.sql --schema prisma/schema.prisma
   ```

   Esa copia primero lo que había en la tabla `materiales_familia_variante_respaldo`
   y luego borra las dos columnas. Si algún día hacen falta, se recuperan de ahí.

   Y para agregar la cuenta bancaria de los proveedores:

   ```bash
   npx prisma db execute --file prisma/migracion-cuenta-bancaria.sql --schema prisma/schema.prisma
   ```

   Esa deja la columna vacía en los proveedores que ya estaban registrados: el
   número de cuenta se captura desde **Proveedores → Editar**.

   Ojo: después de cualquier cambio en `schema.prisma` hay que correr
   `npx prisma generate`. `npm run dev` no lo hace solo (solo lo hacen
   `postinstall` y `build`), y si te lo saltas el sistema se queja con
   `Unknown argument` sobre el campo nuevo.

6. Carga los datos de prueba (usuarios, proveedores y materiales de ejemplo):

   ```bash
   npm run prisma:seed
   ```

## 7. Ejecutar el proyecto

```bash
npm run dev
```

Abre http://localhost:3000 en el navegador. Verás la pantalla de inicio de
sesión.

**Cuentas de prueba** (creadas por el seed):

| Cuenta     | Contraseña   | Rol                     |
|------------|--------------|-------------------------|
| `admin`    | `admin123`   | Administrador           |
| `subadmin` | `compras123` | Responsable de compras   |
| `jefe`     | `compras123` | Jefe inmediato          |
| `compras`  | `compras123` | Responsable de solicitar|

Cambia estas contraseñas antes de entregar el sistema a la fundación,
desde la sección **Usuarios y roles** (solo visible para el administrador).

## 8. Estructura del proyecto

```
compras-camo/
├─ prisma/
│  ├─ schema.prisma      → definición de las tablas (usuarios, proveedores,
│  │                        materiales, órdenes, descargos, bitácora)
│  ├─ migracion-roles.sql→ SQL que migró el enum de roles al catálogo actual
│  ├─ migracion-roles-personalizados.sql → crea la tabla roles y enlaza
│  │                        usuarios.rol con ella (roles editables)
│  ├─ migracion-sin-precios.sql → deja de usar precio/total/precioUltimo
│  │                        (las columnas se conservan en la base)
│  ├─ migracion-programa-por-renglon.sql → el programa pasa a ser de cada
│  │                        renglón y agrega los adjuntos por material
│  ├─ migracion-unidad-por-renglon.sql → la unidad pasa a ser de cada
│  ──────────────────────── renglón y normaliza CAJA/CAJAS, BOTE/BOTES
│  ├─ migracion-cuenta-bancaria.sql → agrega la cuenta bancaria del proveedor
│  ├─ migracion-sin-familia-variante.sql → borra familia/variante del material
│  ──────────────────────── (guarda antes una copia en el respaldo)
│  └─ seed.ts            → datos de prueba
├─ src/
│  ├─ lib/
│  │  ├─ prisma.ts       → conexión a la base de datos
│  │  ├─ auth.ts         → configuración del inicio de sesión (NextAuth)
│  │  ├─ permisos.ts     → matriz de permisos por rol (el centro de todo)
│  │  ├─ imagenes.ts     → subida/borrado de fotos en Supabase Storage
│  │  ├─ adjuntos.ts     → subida/borrado de los archivos que adjunta el
│  │  │                    solicitante (foto o PDF) en cada renglón
│  │  ├─ programas.ts    → catálogo de programas de CAMO (código → nombre)
│  │  ├─ reportes.ts     → reglas de qué entra al reporte y cómo se agrupa
│  │  ├─ exportar-excel.ts → arma los .xlsx (una o varias hojas, con estilo)
│  │  └─ bitacora.ts     → función para registrar cada movimiento
│  ├─ middleware.ts      → exige sesión para entrar a la aplicación
│  └─ app/
│     ├─ login/          → pantalla de inicio de sesión
│     └─ (app)/          → todo lo que requiere sesión iniciada
│        ├─ actions.ts   → toda la lógica: crear, aprobar, rechazar, recibir…
│        ├─ imagen-material.tsx → miniatura compartida de productos
│        ├─ imagenes-cliente.ts → compresión de fotos en el navegador
│        ├─ page.tsx     → panel principal
│        ├─ proveedores/
│        ├─ materiales/
│        ├─ ordenes/
│        ├─ gestion/     → consolidación de compras (los datos se ven al entrar)
│        ├─ inventario/  → descargo de inventario (salida de bodega)
│        ├─ reportes/    → reportes de gestión y de insumos
│        ├─ bitacora/    → solo administrador
│        └─ usuarios/    → solo administrador
└─ .env.example
```

## 9. Imágenes de los materiales

Las fotos de los productos se guardan en **Supabase Storage** (bucket
público `materiales`, que la app crea sola la primera vez):

- En **Materiales → + Nuevo material** hay un campo *Imagen del producto*
  con vista previa (también al editar un material, donde se puede
  reemplazar o quitar).
- Las imágenes se reducen automáticamente a 1200 px en el navegador
  antes de subirse, para no pesar de más.
- En **Órdenes**, la foto del producto se muestra en cada renglón al
  momento de pedirlo y en el detalle de la orden creada.

Para que funcione, `.env` debe traer estas dos claves (consola de
Supabase → *Project Settings → API*):

```
SUPABASE_URL="https://xxxxxxxx.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOi..."
```

Si faltan, el formulario avisa y el resto del sistema sigue funcionando.

## 10. Ver la base de datos visualmente

Prisma trae su propio panel para ver y editar filas sin escribir SQL:

```bash
npm run prisma:studio
```

## 11. Exportar listados a Excel y a PDF

En **Proveedores** y **Materiales** hay dos botones arriba a la derecha:

- **Exportar a Excel** — baja un `.xlsx` con autofiltro y anchos de columna.
- **Exportar a PDF** — abre el diálogo de impresión del navegador con el
  listado ya maquetado para papel. En *Destino* se elige **Guardar como PDF**.

El PDF respeta los filtros que estén puestos en pantalla (búsqueda y categoría
en Materiales; búsqueda y estado en Proveedores) y lleva arriba el logo, la fecha
y el nombre de quien lo sacó. Al imprimir se ocultan el menú, los botones y la
columna de acciones, y el encabezado de la tabla se repite en cada página.

El botón "Imprimir / Guardar como PDF" de **Reportes** funciona igual.

## 12. Exportar los reportes a Excel

En **Reportes** el botón **Exportar a Excel** baja el reporte que se está
viendo en pantalla, con los mismos filtros puestos (tipo de reporte, período y
requisiciones a incluir). Cada tabla del reporte es una hoja del libro:

| Reporte | Hojas del `.xlsx` |
| --- | --- |
| Gestionado | *Por estado* y *Por proveedor* |
| Comprados | *Por material* y *Por categoría* |

Cada hoja lleva el título de la tabla, el período y la fecha de generación,
autofiltro en el encabezado, anchos de columna y una fila de total al final.

Los números del Excel salen de las mismas funciones que usa la página
(`src/lib/reportes.ts`), así que el archivo y la pantalla nunca se
contradicen.

## 13. Publicar el sistema para que la fundación lo use

Cuando esté listo:

1. Sube el código a un repositorio (por ejemplo GitHub).
2. Despliega en [Vercel](https://vercel.com) (gratis para este tamaño de
   proyecto) conectando el repositorio.
3. En Vercel, agrega las mismas variables de `.env` en
   *Settings → Environment Variables*.
4. Usa una base PostgreSQL que la fundación controle (una cuenta de
   Supabase creada con el correo institucional, o un servidor propio),
   no tu cuenta personal — así los datos se quedan con ellos.
5. Corre `npx prisma migrate deploy` contra esa base de producción para
   crear las tablas, y `npm run prisma:seed` una sola vez si quieres
   dejar los datos de ejemplo (o créalos manualmente desde la app).

## 14. Respaldos

Con acceso a la base, un respaldo completo se hace con:

```bash
pg_dump "postgresql://usuario:clave@host:5432/compras_camo" > respaldo.sql
```

Guárdalo en un lugar seguro (Google Drive de la fundación, por ejemplo)
cada semana.
