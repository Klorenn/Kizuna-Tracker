"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { handleOfflineShellClick } from "@/lib/offline-nav";
import { isTabActive } from "./bottom-nav-active";
import { ChartBar, House, Trophy, User, Users } from "@phosphor-icons/react";

const TABS = [
  { href: "/", label: "Hoy", Icon: House },
  { href: "/amigos", label: "Amigos", Icon: Users },
  { href: "/retos", label: "Retos", Icon: Trophy },
  { href: "/resumen", label: "Resumen", Icon: ChartBar },
  { href: "/perfil", label: "Perfil", Icon: User },
] as const;

/** Which tab is lit for a path: see `isTabActive`. */
export function BottomNav() {
  const pathname = usePathname();
  if (pathname === "/listo") return null;
  return (
    <nav aria-label="Principal" className="pointer-events-none fixed inset-x-0 bottom-0">
      <ul data-glass="bar" className="pointer-events-auto mx-auto flex max-w-md border-t border-line bg-paper px-2 pt-1 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, Icon }) => {
          const active = isTabActive(href, pathname);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                // full RSC payload (the default for dynamic routes stops at loading.tsx)
                prefetch={true}
                aria-current={active ? "page" : undefined}
                onClick={(event) => handleOfflineShellClick(event, href, navigator.onLine)}
                className="flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 py-2 text-[12px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
              >
                <span
                  className={`flex h-7 w-[52px] items-center justify-center rounded-full ${
                    active ? "bg-accent-soft text-accent" : "text-muted"
                  }`}
                >
                  <Icon size={20} weight="light" aria-hidden />
                </span>
                <span className={active ? "font-semibold text-ink" : "text-muted"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
