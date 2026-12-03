import Link from "next/link";

/** Sub-pestañas del módulo Usuarios: las cuentas y el catálogo de roles. */
export default function TabsUsuarios({ activa }: { activa: "usuarios" | "roles" }) {
  const tabs = [
    { id: "usuarios" as const, href: "/usuarios", etiqueta: "Usuarios" },
    { id: "roles" as const, href: "/usuarios/roles", etiqueta: "Roles" },
  ];

  return (
    <div className="flex gap-1 border-b border-borde mb-5" role="tablist" aria-label="Secciones de Usuarios">
      {tabs.map((tab) => {
        const esActiva = tab.id === activa;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            role="tab"
            aria-selected={esActiva}
            className={
              "px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 -mb-px " +
              (esActiva
                ? "border-verde text-verde bg-superficie"
                : "border-transparent text-tinta2 hover:text-tinta hover:bg-superficie2")
            }
          >
            {tab.etiqueta}
          </Link>
        );
      })}
    </div>
  );
}
