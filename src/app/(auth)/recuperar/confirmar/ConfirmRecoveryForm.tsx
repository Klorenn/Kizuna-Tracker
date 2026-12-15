"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { confirmRecovery } from "../actions";

export function ConfirmRecoveryForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            // on success the action redirects to the new-password screen
            const r = await confirmRecovery(token).catch(() => ({ ok: false as const, error: "No pudimos continuar. Revisa tu conexión e inténtalo de nuevo." }));
            if (r && !r.ok) setError(r.error);
          })
        }
      >
        {pending ? "Abriendo…" : "Continuar"}
      </Button>
      {error ? (
        <p role="alert" className="text-body text-alert-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
