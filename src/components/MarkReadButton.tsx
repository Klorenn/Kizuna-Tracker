"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markAllRead } from "@/app/(app)/notificaciones/actions";
import { assertOnline } from "@/lib/offline-copy";

/** Accent mono-caps action that sits in the section header. */
export function MarkReadButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          if (!assertOnline(setError)) return;
          start(async () => {
            await markAllRead();
            router.refresh();
          });
        }}
        className="section-label min-h-6 shrink-0 text-accent disabled:opacity-60"
      >
        Marcar leídas
      </button>
      {error ? (
        <p role="alert" className="text-small text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
