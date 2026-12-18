"use client";

import { Bug, ChartBar, ChatCircleText, CreditCard, DotsThree, GearSix, Sparkle, UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { ADMIN_NAV, type AdminSection } from "@/lib/admin/nav";

export type { AdminSection } from "@/lib/admin/nav";

const ICON: Record<AdminSection, ComponentType<{ size?: number; weight?: "light" | "regular"; "aria-hidden"?: boolean }>> = {
  resumen: ChartBar,
  usuarios: UsersThree,
  suscripciones: CreditCard,
  reportes: ChatCircleText,
  errores: Bug,
  novedades: Sparkle,
  ajustes: GearSix,
};

/** Phone bar, same density as the app: four sections plus Más. The rest stay one tap away. */
const BAR: readonly AdminSection[] = ["resumen", "usuarios", "reportes", "errores"];
const MORE: readonly AdminSection[] = ["suscripciones", "novedades", "ajustes"];

const item = (section: AdminSection) => ADMIN_NAV.find((n) => n.section === section)!;

/**
 * `sidebar`: the seven sections, full names, for the desktop rail.
 * `tabs`: a five-item bar. Suscripciones, Novedades and Ajustes live in Más so the labels stay readable.
 */
export type AdminAttention = { reportes: number; errores: number };

const attentionFor = (section: AdminSection, attention?: AdminAttention) =>
  section === "reportes" ? attention?.reportes ?? 0 : section === "errores" ? attention?.errores ?? 0 : 0;

export function AdminNavList({
  current,
  variant,
  attention,
}: {
  current: AdminSection | null;
  variant: "sidebar" | "tabs";
  /** Open reports and recent errors. A badge only when there is something to look at. */
  attention?: AdminAttention;
}) {
  if (variant === "sidebar") {
    return (
      <nav aria-label="Admin">
        <ul className="flex flex-col gap-0.5">
          {ADMIN_NAV.map((n) => (
            <li key={n.section}>
              <SectionLink item={n} active={n.section === current} variant="sidebar" count={attentionFor(n.section, attention)} />
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Admin" className="fixed inset-x-0 bottom-0 z-20 overflow-x-hidden border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md px-2 pt-1">
        {BAR.map((section) => (
          <li key={section} className="min-w-0 flex-1">
            <SectionLink item={item(section)} active={section === current} variant="tabs" count={attentionFor(section, attention)} />
          </li>
        ))}
        <li className="min-w-0 flex-1">
          <MoreTab current={current} />
        </li>
      </ul>
    </nav>
  );
}

function Count({ count }: { count: number }) {
  if (count <= 0) return null;
  const text = count > 99 ? "99+" : String(count);
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-alert px-1 text-[10px] font-semibold leading-none text-paper">
      {text}
    </span>
  );
}

function SectionLink({
  item: n,
  active,
  variant,
  count,
}: {
  item: { section: AdminSection; href: string; label: string };
  active: boolean;
  variant: "sidebar" | "tabs";
  count: number;
}) {
  const Icon = ICON[n.section];
  const name = count > 0 ? `${n.label}, ${count} por ver` : n.label;
  if (variant === "sidebar") {
    return (
      <Link
        href={n.href}
        aria-current={active ? "page" : undefined}
        aria-label={name}
        className={`flex h-10 items-center gap-2.5 rounded-md px-3 text-[15px] transition-colors duration-[120ms] focus-visible:outline-offset-[-2px] ${
          active ? "bg-surface font-semibold text-accent shadow-card ring-1 ring-accent/25" : "font-medium text-muted hover:bg-surface/70 hover:text-ink"
        }`}
      >
        <Icon size={20} weight="regular" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{n.label}</span>
        <Count count={count} />
      </Link>
    );
  }
  return (
    <Link
      href={n.href}
      aria-current={active ? "page" : undefined}
      aria-label={name}
      className="flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[12px] leading-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
    >
      <span className={`relative flex h-7 w-full max-w-[52px] items-center justify-center rounded-full ${active ? "bg-accent-soft text-accent" : "text-muted"}`}>
        <Icon size={20} weight="light" aria-hidden />
        {count > 0 ? (
          <span className="absolute -right-1 -top-1">
            <Count count={count} />
          </span>
        ) : null}
      </span>
      <span className={`max-w-full truncate ${active ? "font-semibold text-ink" : "text-muted"}`}>{n.label}</span>
    </Link>
  );
}

function MoreTab({ current }: { current: AdminSection | null }) {
  const [open, setOpen] = useState(false);
  const active = current !== null && MORE.includes(current);
  useEffect(() => {
    setOpen(false);
  }, [current]);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[12px] leading-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
      >
        <span className={`flex h-7 w-full max-w-[52px] items-center justify-center rounded-full ${active || open ? "bg-accent-soft text-accent" : "text-muted"}`}>
          <DotsThree size={20} weight="light" aria-hidden />
        </span>
        <span className={active || open ? "font-semibold text-ink" : "text-muted"}>Más</span>
      </button>
      {open ? (
        <>
          <button type="button" aria-label="Cerrar menú" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 overflow-hidden rounded-lg border border-line bg-surface shadow-card">
            {MORE.map((section) => {
              const n = item(section);
              const Icon = ICON[section];
              const on = section === current;
              return (
                <Link
                  key={section}
                  href={n.href}
                  role="menuitem"
                  aria-current={on ? "page" : undefined}
                  className={`flex h-12 items-center gap-3 px-4 text-body ${on ? "bg-accent-soft font-semibold text-accent" : "text-ink"}`}
                >
                  <Icon size={20} weight="light" aria-hidden />
                  {n.label}
                </Link>
              );
            })}
          </div>
        </>
      ) : null}
    </>
  );
}
