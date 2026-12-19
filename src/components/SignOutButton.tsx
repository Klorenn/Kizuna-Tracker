"use client";

import { SignOut } from "@phosphor-icons/react";
import { useState } from "react";
import { signOut } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { Sheet } from "@/components/ui/Sheet";
import { clearPomodoroStorage } from "@/lib/pomodoro-store";
import { cleanupOnSignOut } from "@/lib/push-client";

const CLEANUP_BUDGET_MS = 2500;

/** Confirmation copy before signing out (short: what stops on this device). */
export const SIGN_OUT_CONFIRM_TITLE = "¿Cerrar sesión?";
export const SIGN_OUT_CONFIRM_BODY =
  "En este teléfono dejan de llegar las notificaciones de hábitos. Puedes entrar de nuevo cuando quieras.";

/** A redirect thrown by the sign-out server action is Next's navigation, not a failure to retry. */
function isRedirectError(e: unknown): boolean {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

/**
 * Asks once before signing out (a swipe or accidental tap must not drop the session). Removes this
 * device's push subscription and runtime caches, then signs out. Cleanup is best-effort and
 * time-boxed; sign-out is retried once before the failure is shown.
 */
export function SignOutButton({ variant = "button", userId }: { variant?: "button" | "row"; userId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openConfirm() {
    if (busy) return;
    setError(null);
    setConfirm(true);
  }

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
        // the action already navigated; rethrowing from the click handler becomes an unhandled rejection
        if (isRedirectError(e) || (e instanceof Error && e.message === "NEXT_REDIRECT")) return;
        if (attempt === 1) {
          setError("No pudimos cerrar la sesión. Inténtalo de nuevo.");
          setBusy(false);
        }
      }
    }
  }

  return (
    <>
      {variant === "row" ? (
        <ListRow
          type="button"
          disabled={busy}
          onClick={openConfirm}
          icon={<SignOut size={20} weight="light" />}
          label={busy ? "Cerrando sesión…" : "Cerrar sesión"}
          hint="Este dispositivo deja de recibir avisos"
        />
      ) : (
        <Button type="button" variant="secondary" disabled={busy} onClick={openConfirm}>
          <SignOut size={20} weight="light" aria-hidden />
          {busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      )}
      <Sheet
        open={confirm}
        title={SIGN_OUT_CONFIRM_TITLE}
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
        describedBy="cerrar-sesion-cuerpo"
      >
        <p id="cerrar-sesion-cuerpo" className="text-body text-muted">
          {SIGN_OUT_CONFIRM_BODY}
        </p>
        {error ? (
          <p role="alert" className="text-small text-alert">
            {error}
          </p>
        ) : null}
        <Button onClick={handleSignOut} disabled={busy}>
          {busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
        <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy}>
          Cancelar
        </Button>
      </Sheet>
    </>
  );
}
