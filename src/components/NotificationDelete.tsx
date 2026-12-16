"use client";

import { X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAllNotifications, deleteNotification } from "@/app/(app)/notificaciones/actions";
import { assertOnline } from "@/lib/offline-copy";

const FAILED = "No pudimos borrarla. Inténtalo de nuevo.";

/** The X at the end of a notification row. */
export function DeleteNotificationButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <button
      type="button"
      aria-label={error ? `${error} ${title}` : `Borrar: ${title}`}
      disabled={pending}
      onClick={() => {
        setError(null);
        if (!assertOnline(setError)) return;
        start(async () => {
          const r = await deleteNotification(id);
          setError(r.ok ? null : FAILED);
          if (r.ok) router.refresh();
        });
      }}
      className={`-mr-3 flex size-11 shrink-0 items-center justify-center disabled:opacity-40 ${error ? "text-alert-text" : "text-muted hover:text-ink"}`}
    >
      <X size={18} weight="light" aria-hidden />
    </button>
  );
}

/** "Borrar todas" under the list; asks once before emptying it. */
export function ClearNotificationsButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="section-label min-h-11 self-center px-3 text-muted hover:text-ink"
      >
        Borrar todas
      </button>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <p className="text-small text-muted">{error ?? "¿Borrar todas las notificaciones?"}</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className="section-label min-h-11 px-3 text-muted disabled:opacity-60"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setError(null);
            if (!assertOnline(setError)) return;
            start(async () => {
              const r = await deleteAllNotifications();
              if (!r.ok) return setError(r.error);
              setConfirming(false);
              router.refresh();
            });
          }}
          className="section-label min-h-11 px-3 text-alert-text disabled:opacity-60"
        >
          Sí, borrar
        </button>
      </div>
    </div>
  );
}
