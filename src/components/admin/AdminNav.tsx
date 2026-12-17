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
 * `tabs`: the phone's bottom bar, like the app's own: all seven at once, icon over a short label.
 * Width is shared with flex (no fixed pill wider than the cell), so a 360 px phone does not scroll sideways.
 */
export function AdminNavList({ current, variant }: { current: AdminSection | null; variant: "sidebar" | "tabs" }) {
  const sidebar = variant === "sidebar";
  return (
    <nav
      aria-label="Admin"
      className={
        sidebar
          ? ""
          : "fixed inset-x-0 bottom-0 z-20 overflow-x-hidden border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]"
      }
    >
      <ul className={sidebar ? "flex flex-col gap-0.5" : "mx-auto flex max-w-xl"}>
        {ADMIN_NAV.map((n) => {
          const active = n.section === current;
          const Icon = ICON[n.section];
          return (
            <li key={n.section} className={sidebar ? undefined : "min-w-0 flex-1"}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                aria-label={sidebar ? undefined : n.label}
                className={
                  sidebar
                    ? `flex h-10 items-center gap-2.5 rounded-md px-3 text-[15px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "bg-surface font-semibold text-accent shadow-card ring-1 ring-accent/25" : "font-medium text-muted hover:bg-surface/70 hover:text-ink"
                      }`
                    : `flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] leading-none transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "font-semibold text-ink" : "font-medium text-muted"
                      }`
                }
              >
                {sidebar ? (
                  <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden />
                ) : (
                  // shrink with the cell: a fixed w-11 pill in seven columns overflows a phone
                  <span
                    className={`flex h-7 w-full max-w-9 items-center justify-center rounded-full ${
                      active ? "bg-accent-soft text-accent" : ""
                    }`}
                  >
                    <Icon size={18} weight={active ? "fill" : "regular"} aria-hidden />
                  </span>
                )}
                {sidebar ? n.label : <span className="max-w-full truncate px-0.5">{SHORT[n.section] ?? n.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
