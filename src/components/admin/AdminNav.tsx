import { Bug, ChartBar, ChatCircleText, CreditCard, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ComponentType } from "react";

export type AdminSection = "resumen" | "usuarios" | "suscripciones" | "reportes" | "errores";

export const ADMIN_NAV: readonly { section: AdminSection; href: string; label: string }[] = [
  { section: "resumen", href: "/admin", label: "Resumen" },
  { section: "usuarios", href: "/admin/usuarios", label: "Usuarios" },
  { section: "suscripciones", href: "/admin/suscripciones", label: "Suscripciones" },
  { section: "reportes", href: "/admin/reportes", label: "Reportes" },
  { section: "errores", href: "/admin/errores", label: "Errores" },
];

const ICON: Record<AdminSection, ComponentType<{ size?: number; weight?: "light" | "fill" | "regular"; "aria-hidden"?: boolean }>> = {
  resumen: ChartBar,
  usuarios: UsersThree,
  suscripciones: CreditCard,
  reportes: ChatCircleText,
  errores: Bug,
};

/** Segmented tab bar; scrolls sideways on narrow screens. The current tab sits raised, bold and filled. */
export function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav aria-label="Admin" className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]">
      <ul className="flex w-max min-w-full gap-1 rounded-md bg-field p-1">
        {ADMIN_NAV.map((n) => {
          const active = n.section === current;
          const Icon = ICON[n.section];
          return (
            <li key={n.section} className="flex-1">
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[14px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
                  active ? "bg-raised font-semibold text-ink shadow-card" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <Icon size={18} weight={active ? "fill" : "regular"} aria-hidden />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
