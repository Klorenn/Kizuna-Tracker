"use client";

import { WifiSlash } from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Says so when the device loses its connection, so a check-in that does not save or a screen that does
 * not open has an explanation. In flow at the top (like the maintenance pill): it never covers content.
 * The server render and a browser that cannot tell both count as online.
 */
export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div className="flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <span
        role="status"
        className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-label font-semibold text-paper shadow-card"
      >
        <WifiSlash size={14} weight="fill" className="shrink-0" aria-hidden />
        Sin conexión. Puede que lo que marques no se guarde.
      </span>
    </div>
  );
}
