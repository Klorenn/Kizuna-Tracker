import Link from "next/link";

export type AdminSection = "resumen" | "usuarios" | "suscripciones" | "reportes" | "errores";

export const ADMIN_NAV: readonly { section: AdminSection; href: string; label: string }[] = [
  { section: "resumen", href: "/admin", label: "Resumen" },
  { section: "usuarios", href: "/admin/usuarios", label: "Usuarios" },
  { section: "suscripciones", href: "/admin/suscripciones", label: "Suscripciones" },
  { section: "reportes", href: "/admin/reportes", label: "Reportes" },
  { section: "errores", href: "/admin/errores", label: "Errores" },
];

export function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Admin">
      {ADMIN_NAV.map((n) => {
        const active = n.section === current;
        return (
          <Link
            key={n.section}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-caption ${active ? "border-ink text-ink font-semibold" : "border-line text-ink"}`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
