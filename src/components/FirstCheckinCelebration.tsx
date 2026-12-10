"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CelebrationSheet } from "@/components/CelebrationSheet";
import { useNativeShell } from "@/components/NativeShell";
import { Button } from "@/components/ui/Button";
import { holdCelebrations } from "@/lib/celebration-bus";
import { FIRST_CHECKIN_KEY, shouldCelebrateFirstCheckin } from "@/lib/first-day";
import { enablePush } from "@/lib/push-client";

function readSeen(): string | null {
  try {
    return localStorage.getItem(FIRST_CHECKIN_KEY);
  } catch {
    return null;
  }
}

function canAskPush(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    "Notification" in window &&
    "PushManager" in window &&
    Notification.permission === "default"
  );
}

/**
 * Hoy: the account's very first check-in gets one short celebration ("¡Primer check-in!"), once per device,
 * and, when notifications are off on the web, the day-2 hook that reuses the existing enablePush flow.
 * Mounted before DayCompleteWatcher so it holds the other celebrations while it is open.
 */
export function FirstCheckinCelebration({
  totalCheckins,
  todayCheckins,
  hasPush,
}: {
  totalCheckins: number | null;
  todayCheckins: number;
  hasPush: boolean;
}) {
  const native = useNativeShell();
  const [open, setOpen] = useState(false);
  const [offerPush, setOfferPush] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const release = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!shouldCelebrateFirstCheckin({ totalCheckins, todayCheckins, seen: readSeen() })) return;
    try {
      localStorage.setItem(FIRST_CHECKIN_KEY, "1");
    } catch {
      // private mode: it may show again on this device, never twice in one visit (the count rule still holds)
    }
    release.current = holdCelebrations();
    setOfferPush(!native && !hasPush && canAskPush());
    setOpen(true);
  }, [totalCheckins, todayCheckins, hasPush, native]);

  const close = useCallback(() => {
    setOpen(false);
    release.current?.();
    release.current = null;
  }, []);
  useEffect(() => () => release.current?.(), []);

  async function turnOn() {
    const result = await enablePush();
    if (result === "granted") {
      setPushMessage("Listo. Te aviso mañana.");
      setOfferPush(false);
    } else if (result === "denied") {
      setPushMessage("Los avisos están bloqueados. Puedes activarlos en los ajustes.");
      setOfferPush(false);
    } else {
      setPushMessage("No pudimos activar los avisos. Inténtalo de nuevo.");
    }
  }

  return (
    <CelebrationSheet open={open} title="¡Primer check-in!" asset="jump" onClose={close}>
      <p className="text-body text-muted" role="status" aria-live="polite">
        Mañana vuelve para empezar tu racha.
      </p>
      {offerPush ? (
        <>
          <p className="text-small text-muted">Te aviso mañana para no perder tu racha.</p>
          <Button variant="secondary" className="w-auto!" onClick={turnOn}>
            Avisarme mañana
          </Button>
        </>
      ) : null}
      {pushMessage ? (
        <p className="text-small text-muted" role="status" aria-live="polite">
          {pushMessage}
        </p>
      ) : null}
    </CelebrationSheet>
  );
}
