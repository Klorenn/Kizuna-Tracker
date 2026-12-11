"use client";

import { SignOut } from "@phosphor-icons/react";
import { useState } from "react";
import { signOut } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { clearPomodoroStorage } from "@/lib/pomodoro-store";
import { cleanupOnSignOut } from "@/lib/push-client";

const CLEANUP_BUDGET_MS = 2500;

/** A redirect thrown by the sign-out server action is Next's navigation, not a failure to retry. */
function isRedirectError(e: unknown): boolean {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

/**
 * Removes this device's push subscription and runtime caches, then signs out. The cleanup is
 * best-effort and time-boxed (a hung service worker must never swallow the tap), and the sign-out
 * itself is retried once before the failure is shown — tapping this button always ends somewhere:
 * signed out, or a visible error with the button re-enabled.
 */
export function SignOutButton({ variant = "button", userId }: { variant?: "button" | "row"; userId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      clearPomodoroStorage(userId);
    } catch {
      // local cleanup must never block the sign-out either
    }
    await Promise.race([
      cleanupOnSignOut().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, CLEANUP_BUDGET_MS)),
    ]);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await signOut();
        return; // the server action redirects to /bienvenida
      } catch (e) {
        if (isRedirectError(e)) throw e;
        if (attempt === 1) {
          setError("No pudimos cerrar la sesión. Inténtalo de nuevo.");
          setBusy(false);
        }
      }
    }
  }

  return (
    <form action={handleSignOut}>
      {variant === "row" ? (
        <ListRow
          type="submit"
          disabled={busy}
          icon={<SignOut size={20} weight="light" />}
          label={busy ? "Cerrando sesión…" : "Cerrar sesión"}
          hint="Este dispositivo deja de recibir avisos"
        />
      ) : (
        <Button type="submit" variant="secondary" disabled={busy}>
          <SignOut size={20} weight="light" aria-hidden />
          {busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      )}
      {error ? (
        <p role="alert" className="px-4 py-2 text-small text-alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
