import { Bug, ChartBar, ChatCircleText, CreditCard, GearSix, Sparkle, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ComponentType } from "react";
import { ADMIN_NAV, type AdminSection } from "@/lib/admin/nav";

export type { AdminSection } from "@/lib/admin/nav";

const ICON: Record<AdminSection, ComponentType<{ size?: number; weight?: "light" | "fill" | "regular"; "aria-hidden"?: boolean }>> = {
  resumen: ChartBar,
  usuarios: UsersThree,
  suscripciones: CreditCard,
  reportes: ChatCircleText,
  errores: Bug,
  novedades: Sparkle,
  ajustes: GearSix,
};

/** Labels that fit a seventh of a phone's width; the link keeps its full name for screen readers. */
const SHORT: Partial<Record<AdminSection, string>> = { suscripciones: "Plus", novedades: "Notas" };

/**
 * The seven admin sections. `sidebar`: vertical list for the desktop rail.
 * `tabs`: the phone's bottom bar, like the app's own: all seven at once, icon over a short label. The current one is bold, filled and aria-current.
 */
export function AdminNavList({ current, variant }: { current: AdminSection | null; variant: "sidebar" | "tabs" }) {
  const sidebar = variant === "sidebar";
  return (
    <nav aria-label="Admin" className={sidebar ? "" : "fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]"}>
      <ul className={sidebar ? "flex flex-col gap-0.5" : "mx-auto grid max-w-xl grid-cols-7 px-1 pt-1"}>
        {ADMIN_NAV.map((n) => {
          const active = n.section === current;
          const Icon = ICON[n.section];
          return (
            <li key={n.section} className={sidebar ? undefined : "min-w-0"}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                aria-label={sidebar ? undefined : n.label}
                className={
                  sidebar
                    ? `flex h-10 items-center gap-2.5 rounded-md px-3 text-[15px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "bg-surface font-semibold text-accent shadow-card ring-1 ring-accent/25" : "font-medium text-muted hover:bg-surface/70 hover:text-ink"
                      }`
                    : `flex min-h-14 flex-col items-center justify-center gap-1 py-1.5 text-[10px] leading-none transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "font-semibold text-ink" : "font-medium text-muted"
                      }`
                }
              >
                {sidebar ? (
                  <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />
                ) : (
                  // the app's own tab look: the icon in a pill that lights up
                  <span className={`flex h-7 w-11 items-center justify-center rounded-full ${active ? "bg-accent-soft text-accent" : ""}`}>
                    <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />
                  </span>
                )}
                {sidebar ? n.label : <span className="max-w-full truncate">{SHORT[n.section] ?? n.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
