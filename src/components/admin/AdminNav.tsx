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

/**
 * The seven admin sections. `sidebar`: vertical list for the desktop rail.
 * `tabs`: segmented bar that scrolls sideways on narrow screens. The current one is bold, filled and aria-current.
 */
export function AdminNavList({ current, variant }: { current: AdminSection | null; variant: "sidebar" | "tabs" }) {
  const sidebar = variant === "sidebar";
  return (
    <nav aria-label="Admin" className={sidebar ? "" : "-mx-5 overflow-x-auto px-5 [scrollbar-width:none]"}>
      <ul className={sidebar ? "flex flex-col gap-0.5" : "flex w-max min-w-full gap-1 rounded-md bg-field p-1"}>
        {ADMIN_NAV.map((n) => {
          const active = n.section === current;
          const Icon = ICON[n.section];
          return (
            <li key={n.section} className={sidebar ? undefined : "flex-1"}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={
                  sidebar
                    ? `flex h-10 items-center gap-2.5 rounded-md px-3 text-[15px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "bg-surface font-semibold text-accent shadow-card ring-1 ring-accent/25" : "font-medium text-muted hover:bg-surface/70 hover:text-ink"
                      }`
                    : `flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[14px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                        active ? "bg-raised font-semibold text-ink shadow-card" : "font-medium text-muted hover:text-ink"
                      }`
                }
              >
                <Icon size={sidebar ? 20 : 18} weight={active ? "fill" : "regular"} aria-hidden />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
