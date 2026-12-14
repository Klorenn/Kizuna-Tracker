"use client";

import { ShieldStar, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setAdminBarVisible } from "@/app/admin-bar-actions";
import { Toggle } from "@/components/ui/Toggle";

/**
 * The strip an admin sees at the top of the app: one tap to the admin panel, and an X to hide it on
 * this device (Ajustes > Administración brings it back). In flow, so it never covers content.
 * Rendered by the app layout only for an admin.
 */
export function AdminBar() {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [, start] = useTransition();
  if (hidden) return null;
  return (
    <div className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div
        data-glass="accent"
        className="mx-auto flex h-11 max-w-md items-center gap-1 rounded-full bg-accent pl-4 pr-1 text-on-accent shadow-card"
      >
        <Link href="/admin" className="flex h-11 min-w-0 flex-1 items-center gap-2 text-small font-semibold">
          <ShieldStar size={18} weight="fill" className="shrink-0" aria-hidden />
          <span className="truncate">Ver panel de administración</span>
        </Link>
        <button
          type="button"
          aria-label="Ocultar la franja de administración"
          onClick={() => {
            setHidden(true);
            start(async () => {
              const r = await setAdminBarVisible(false).catch(() => ({ ok: false as const }));
              if (!r.ok) setHidden(false);
              else router.refresh();
            });
          }}
          className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-on-accent/15"
        >
          <X size={16} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Ajustes > Administración: show or hide the strip. Optimistic; goes back if the save fails. */
export function AdminBarSwitch({ initial }: { initial: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, start] = useTransition();
  function toggle() {
    const next = !on;
    setOn(next);
    start(async () => {
      const r = await setAdminBarVisible(next).catch(() => ({ ok: false as const }));
      if (!r.ok) setOn(!next);
      else router.refresh();
    });
  }
  return (
    <div className="flex min-h-11 items-center gap-3 border-b border-line px-4 py-3">
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-ink">
        <ShieldStar size={20} weight="light" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body text-ink">Mostrar la franja de administración</span>
        <span id="admin-bar-hint" className="text-small text-muted">
          El acceso rápido al panel, arriba en la app. Solo lo ves tú, en este dispositivo.
        </span>
      </span>
      <Toggle touch checked={on} onChange={toggle} label="Mostrar la franja de administración" describedBy="admin-bar-hint" disabled={busy} />
    </div>
  );
}
