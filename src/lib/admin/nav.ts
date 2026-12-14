export type AdminSection = "resumen" | "usuarios" | "suscripciones" | "reportes" | "errores" | "novedades" | "ajustes";

export const ADMIN_NAV: readonly { section: AdminSection; href: string; label: string }[] = [
  { section: "resumen", href: "/admin", label: "Resumen" },
  { section: "usuarios", href: "/admin/usuarios", label: "Usuarios" },
  { section: "suscripciones", href: "/admin/suscripciones", label: "Suscripciones" },
  { section: "reportes", href: "/admin/reportes", label: "Reportes" },
  { section: "errores", href: "/admin/errores", label: "Errores" },
  { section: "novedades", href: "/admin/novedades", label: "Novedades" },
  { section: "ajustes", href: "/admin/ajustes", label: "Ajustes" },
];

/** Which admin section is lit for a path; nested pages (/admin/usuarios/<id>) keep their section. */
export function adminSectionFor(pathname: string | null | undefined): AdminSection | null {
  if (!pathname) return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/admin") return "resumen";
  for (const n of ADMIN_NAV) {
    if (n.section !== "resumen" && (path === n.href || path.startsWith(`${n.href}/`))) return n.section;
  }
  return null;
}
