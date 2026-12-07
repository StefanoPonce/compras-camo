// Matriz de permisos por rol — Sistema de compras Fundación CAMO
//
// Un solo lugar define qué puede hacer cada rol. Tanto las páginas del
// servidor como los componentes del navegador importan `puede()` para
// decidir si muestran un botón, un menú o si dejan pasar al usuario.
//
//   Administrador           → acceso total (usuarios, bitácora, reportes,
//                             proveedores, materiales, órdenes, inventario,
//                             gestión, compras)
//   Responsable de compras  → reportes, crear y autorizar órdenes,
//                             alimentar la BD y consultar Gestión y Compras
//   Jefe inmediato          → crear y autorizar órdenes de SU área, reportes y
//                             consultar Gestión y Compras
//   Responsable de gestión  → consultar todas las requisiciones, la
//                             consolidación de Gestión, el módulo Compras,
//                             descargar inventario y ver reportes (no autoriza
//                             ni recibe)
//   Responsable de solicitar→ crear requisiciones y descargar inventario
//
// EDICIÓN DE UNA REQUISICIÓN: no es un permiso del rol, es un derecho de su
// solicitante. Solo quien la pidió la corrige, y solo mientras esté en
// Borrador, Pendiente o Rechazada (una aprobada o recibida ya no se toca).
// Ningún otro rol llega a editarla —ni el jefe inmediato, ni la
// administración—: si hace falta un cambio, se le pide al solicitante.
//
// Gestión y Compras trabajan sobre los mismos renglones: en Gestión se marca
// cada material como Gestionado o Pendiente de Compra y lo que queda pendiente
// aparece en Compras, donde además se registra la entrega (Entregado).
//
// Visibilidad del historial de requisiciones: los roles con "ordenes.verTodas"
// (administrador, responsable de compras, jefe inmediato y responsable de gestión)
// ven el historial completo. Cualquier otro usuario ve únicamente las
// requisiciones que él creó.
//
// Los módulos visibles se personalizan por usuario desde **Usuarios**: el
// administrador puede dar cualquier módulo del catálogo (los 10) a cualquier
// rol, sin importar el que tenga. Este archivo define lo que cada rol trae
// POR DEFECTO; marcar un módulo de más otorga también las acciones de ese
// módulo (puede()), y desmarcar uno se lo quita.

/** Clave del rol en el catálogo (tabla roles). Los 5 del sistema conservan su
 *  clave de siempre; los roles nuevos reciben una clave generada a partir del
 *  nombre. El nombre visible se guarda aparte (roles.nombre). */
export type Rol = string;

/** Claves de los roles que traen su matriz de permisos fija en este archivo. */
export type RolSistema =
  | "administrador"
  | "sub_administrador"
  | "jefe_inmediato"
  | "responsable_gestion"
  | "responsable_solicitante";

export type Permiso =
  /** Crear usuarios, dar permisos y resetear contraseñas */
  | "usuarios.gestionar"
  /** Ver la bitácora de movimientos */
  | "bitacora.ver"
  /** Ver y generar reportes */
  | "reportes.ver"
  /** Consultar la consolidación de requisiciones de compra */
  | "consolidacion.ver"
  /** Marcar cada material de la consolidación como gestionado o pendiente */
  | "consolidacion.editar"
  /** Consultar el módulo Compras (materiales pendientes y entregados) */
  | "compras.ver"
  /** Marcar materiales como gestionados, pendientes o entregados en Compras */
  | "compras.editar"
  /** Crear, editar y eliminar proveedores */
  | "proveedores.gestionar"
  /** Crear, editar y eliminar materiales (insumos) */
  | "materiales.gestionar"
  /** Crear requisiciones (órdenes de compra) */
  | "ordenes.crear"
  // No existe "editar" como permiso: una requisición solo la corrige su
  // solicitante y solo en Borrador, Pendiente o Rechazada (ver cabecera).
  /** Aprobar o rechazar órdenes */
  | "ordenes.autorizar"
  /** Marcar órdenes como recibidas (suma al inventario) */
  | "ordenes.recibir"
  /** Ver las requisiciones de todos, no solo las propias */
  | "ordenes.verTodas"
  /** Restar productos del inventario (descargo) */
  | "inventario.descargar";

/** Módulos que se pueden mostrar en el menú y proteger por usuario. */
export type Modulo =
  | "panel"
  | "ordenes"
  | "proveedores"
  | "materiales"
  | "gestion"
  | "compras"
  | "inventario"
  | "reportes"
  | "bitacora"
  | "usuarios";

export const MODULOS: { valor: Modulo; etiqueta: string; descripcion: string }[] = [
  { valor: "panel", etiqueta: "Panel", descripcion: "Resumen general del sistema" },
  { valor: "ordenes", etiqueta: "Órdenes de compra", descripcion: "Solicitudes y seguimiento de compras" },
  { valor: "proveedores", etiqueta: "Proveedores", descripcion: "Catálogo y datos de proveedores" },
  { valor: "materiales", etiqueta: "Materiales", descripcion: "Catálogo e inventario de materiales" },
  { valor: "gestion", etiqueta: "Gestión", descripcion: "Consolidación de requisiciones de compra" },
  { valor: "compras", etiqueta: "Compras", descripcion: "Materiales pendientes de comprar y entregas" },
  { valor: "inventario", etiqueta: "Descargo de inventario", descripcion: "Salidas y descargos de bodega" },
  { valor: "reportes", etiqueta: "Reportes", descripcion: "Reportes de gestión y compras" },
  { valor: "bitacora", etiqueta: "Bitácora", descripcion: "Historial de movimientos del sistema" },
  { valor: "usuarios", etiqueta: "Usuarios y roles", descripcion: "Administración de usuarios, roles y accesos" },
];

/** Valor guardado cuando el usuario todavía usa los módulos de su rol. */
export const MODULOS_DEL_ROL = "__rol__" as const;

/** Token que se guarda en `Usuario.modulosPermitidos` para QUITARLE el campo
 *  "Proveedor" del formulario de requisiciones a un usuario concreto.
 *
 *  No es un módulo: `normalizarModulos()` lo filtra contra MODULOS, así que no
 *  aparece en el menú ni otorga acciones. Solo lo leen `veCampoProveedor()` y
 *  el JWT (ver src/lib/auth.ts), que lo convierte en `session.user.veCampoProveedor`.
 *
 *  Se guarda como negación para que el comportamiento por omisión siga siendo
 *  el de siempre: cualquier usuario SIN el token ve el campo, y el
 *  administrador lo oculta desde Usuarios cuando desmarca la casilla. */
export const SIN_CAMPO_PROVEEDOR = "sin_campo_proveedor";

/** ¿Este usuario ve el campo "Proveedor" al crear o editar una requisición?
 *  `modulos` es el arreglo CRUDO de la base (modulosPermitidos), porque ahí
 *  vive el token; el de la sesión ya viene filtrado. */
export function veCampoProveedor(modulos: readonly string[] | null | undefined): boolean {
  return !(modulos ?? []).includes(SIN_CAMPO_PROVEEDOR);
}

/** Módulos que cada rol trae POR DEFECTO al crear un usuario. El administrador
 *  puede luego quitar o agregar cualquiera de los 10 desde Usuarios; esta
 *  lista solo precarga el panel. */
export const MODULOS_POR_ROL: Record<string, Modulo[]> = {
  administrador: MODULOS.map((m) => m.valor),
  sub_administrador: ["panel", "ordenes", "proveedores", "materiales", "gestion", "compras", "inventario", "reportes"],
  jefe_inmediato: ["panel", "ordenes", "proveedores", "materiales", "gestion", "compras", "reportes"],
  // Requisiciones, Gestión, Compras, Descargo de inventario y Reportes (más el
  // panel, que siempre está).
  responsable_gestion: ["panel", "ordenes", "gestion", "compras", "inventario", "reportes"],
  responsable_solicitante: ["panel", "ordenes", "proveedores", "materiales", "inventario"],
};

export function modulosDeRol(rol: string | null | undefined): Modulo[] {
  const lista = MODULOS_POR_ROL[rol ?? ""];
  return lista ? [...lista] : ["panel"];
}

/** Convierte el valor de la base en una lista segura para la sesión.
 *
 *  A diferencia del alcance por rol, aquí se acepta CUALQUIER módulo del
 *  catálogo: el administrador puede dar acceso total a cualquiera, así que
 *  solo se filtra contra MODULOS (los 10) y se garantiza el panel. */
export function normalizarModulos(
  valor: readonly string[] | null | undefined,
  rol: string | null | undefined,
): Modulo[] {
  // Un administrador siempre conserva acceso total para no quedarse fuera
  // del panel que le permite administrar a los demás usuarios.
  if (rol === "administrador") return MODULOS.map((m) => m.valor);

  const elegidos = new Set(valor ?? []);
  // "__rol__" o lista vacía → los módulos por defecto del rol.
  const porDefecto = !valor || (valor.length === 1 && valor[0] === MODULOS_DEL_ROL);
  const lista = porDefecto
    ? modulosDeRol(rol)
    : MODULOS.map((m) => m.valor).filter((modulo) => elegidos.has(modulo));

  // Se respeta tal como lo marcó el administrador, incluidos Panel y
  // Usuarios y roles. Un administrador siempre conserva los 10 (ver arriba).
  return lista;
}

export function puedeVerModulo(
  rol: string | null | undefined,
  valor: readonly string[] | null | undefined,
  modulo: Modulo,
): boolean {
  return normalizarModulos(valor, rol).includes(modulo);
}

/** Módulo que protege cada permiso de escritura del servidor. */
export const MODULO_DE_PERMISO: Partial<Record<Permiso, Modulo>> = {
  "usuarios.gestionar": "usuarios",
  "bitacora.ver": "bitacora",
  "reportes.ver": "reportes",
  "consolidacion.ver": "gestion",
  "consolidacion.editar": "gestion",
  "compras.ver": "compras",
  "compras.editar": "compras",
  "proveedores.gestionar": "proveedores",
  "materiales.gestionar": "materiales",
  "ordenes.crear": "ordenes",
  "ordenes.autorizar": "ordenes",
  "ordenes.recibir": "ordenes",
  "ordenes.verTodas": "ordenes",
  "inventario.descargar": "inventario",
};

const ADMIN: Permiso[] = [
  "usuarios.gestionar",
  "bitacora.ver",
  "reportes.ver",
  "consolidacion.ver",
  "consolidacion.editar",
  "compras.ver",
  "compras.editar",
  "proveedores.gestionar",
  "materiales.gestionar",
  "ordenes.crear",
  "ordenes.autorizar",
  // "ordenes.recibir" no va aquí: registrar la entrega es tarea exclusiva
  // del responsable de compras, quien además escribe el nombre de quien recibe.
  "ordenes.verTodas",
  "inventario.descargar",
];

// Ningún rol trae permiso de edición de requisiciones: corregirla es un
// derecho de SU solicitante y solo mientras esté en Borrador, Pendiente o
// Rechazada (ver la cabecera de este archivo).
export const PERMISOS_POR_ROL: Record<string, Permiso[]> = {
  administrador: ADMIN,
  sub_administrador: [
    "reportes.ver",
    "consolidacion.ver",
    "consolidacion.editar",
    "compras.ver",
    "compras.editar",
    "proveedores.gestionar",
    "materiales.gestionar",
    "ordenes.crear",
    "ordenes.autorizar",
    // Único rol que registra la entrega de una requisición: marca la orden
    // como recibida (suma al inventario) y escribe quién recibió el material.
    "ordenes.recibir",
    "ordenes.verTodas",
    "inventario.descargar",
  ],
  jefe_inmediato: [
    "reportes.ver",
    "consolidacion.ver",
    "consolidacion.editar",
    "compras.ver",
    "compras.editar",
    "ordenes.crear",
    "ordenes.autorizar",
    "ordenes.verTodas",
  ],
  // Consulta el historial completo de requisiciones, pero no aprueba, no
  // recibe ni edita las de otros: solo crea las suyas.
  responsable_gestion: [
    "ordenes.crear",
    "ordenes.verTodas",
    "consolidacion.ver",
    "consolidacion.editar",
    "compras.ver",
    "compras.editar",
    "inventario.descargar",
    "reportes.ver",
  ],
  responsable_solicitante: [
    "ordenes.crear",
    // Ya no registra la entrega de sus propias requisiciones: eso lo hace
    // el responsable de compras al recibir el material.
    "inventario.descargar",
  ],
};

/** Módulos que el administrador concedió de más, fuera del alcance normal del
 *  rol. Un módulo así da acceso completo a TODAS las acciones de ese módulo,
 *  sin importar el rol (es el "full access" del panel de Usuarios). */
export function modulosExtra(
  rol: string | null | undefined,
  valor: readonly string[] | null | undefined,
): Modulo[] {
  if (!valor) return [];
  const propios = new Set(modulosDeRol(rol));
  return normalizarModulos(valor, rol).filter((modulo) => !propios.has(modulo));
}

/** ¿Tiene ese usuario ese permiso?
 *
 *  - Rol del sistema: manda su matriz de permisos (PERMISOS_POR_ROL). Si el
 *    administrador le concedió un módulo de más (ver modulosExtra), ese módulo
 *    también le da todas sus acciones.
 *  - Rol personalizado (creado en Usuarios → Roles): sus acciones salen de los
 *    módulos marcados; cada módulo concede todo lo que protege.
 *
 *  Un rol sin matriz y sin módulos no tiene ningún permiso. */
export function puede(
  rol: string | null | undefined,
  permiso: Permiso,
  modulos?: readonly string[] | null,
): boolean {
  const lista = PERMISOS_POR_ROL[rol ?? ""];
  if (lista?.includes(permiso)) return true;

  const modulo = MODULO_DE_PERMISO[permiso];
  if (!modulo || !modulos) return false;

  // Rol personalizado: el módulo marcado da acceso completo a sus acciones.
  if (!lista) return normalizarModulos(modulos, rol).includes(modulo);

  // Rol del sistema: solo los módulos concedidos de más dan acciones extra.
  return modulosExtra(rol, modulos).includes(modulo);
}

/** ¿Este rol solo ve su propio inventario: los materiales de las requisiciones
 *  que él solicitó (pendientes o ya recibidas) y los descargos que él registró?
 *  Los demás roles ven el inventario completo de la fundación. */
export function inventarioPropio(rol: string | null | undefined): boolean {
  return rol === "responsable_solicitante";
}

/** Nombre bonito del rol para mostrar en el menú, la bitácora y las etiquetas.
 *  `nombreGuardado` es roles.nombre: si viene, manda (permite renombrar hasta
 *  los roles del sistema). Sin él se usan las etiquetas de siempre. */
export function nombreRol(
  rol: string | null | undefined,
  nombreGuardado?: string | null,
): string {
  const guardado = (nombreGuardado ?? "").trim();
  if (guardado) return guardado;
  switch (rol) {
    case "administrador": return "Administrador";
    case "sub_administrador": return "Responsable de compras";
    case "jefe_inmediato": return "Jefe inmediato";
    case "responsable_gestion": return "Responsable de gestión";
    case "responsable_solicitante": return "Responsable de solicitar";
    default: return rol || "—";
  }
}

/** Clase CSS de la etiqueta de color según el rol. */
export function claseRol(rol: string | null | undefined): string {
  switch (rol) {
    case "administrador": return "et-admin";
    case "sub_administrador": return "et-subadmin";
    case "jefe_inmediato": return "et-jefe";
    case "responsable_gestion": return "et-gestion";
    case "responsable_solicitante": return "et-responsable";
    default: return "et-usuario";
  }
}

/** Clave generada a partir del nombre de un rol nuevo: "Bodeguero Central"
 *  → "bodeguero_central". Si ya existe, se le agrega un número. */
export function claveDeRol(nombre: string, existentes: Iterable<string>): string {
  const base =
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "rol";
  const usadas = new Set(existentes);
  if (!usadas.has(base)) return base;
  let n = 2;
  while (usadas.has(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}
