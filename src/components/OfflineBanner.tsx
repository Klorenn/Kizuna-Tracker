"use client";

import { WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { OFFLINE_COPY } from "@/lib/offline-copy";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** How long "Conexión recuperada" stays after the connection returns. */
export const BACK_ONLINE_MS = 4000;

/**
 * Says so when the device loses its connection, and again when it gets it back. Offline, plain
 * check-ins, steps and quantity taps are kept and sent later; other actions need the connection (see
 * OFFLINE_COPY.needsNetwork). In flow at the top (like the maintenance pill): it never covers content.
 * The server render and a browser that cannot tell both count as online; nothing shows while the
 * connection has simply been there all along.
 */
export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const wasOffline = useRef(false);
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setBack(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBack(true);
    const t = setTimeout(() => setBack(false), BACK_ONLINE_MS);
    return () => clearTimeout(t);
  }, [online]);

  if (online && !back) return null;
  return (
    <div className="flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <span
        role="status"
        className={`inline-flex min-h-7 max-w-lg items-center gap-1.5 rounded-full px-3 py-1 text-center text-label font-semibold shadow-card ${
          online ? "bg-accent text-on-accent" : "bg-ink text-paper"
        }`}
      >
        {online ? <WifiHigh size={14} weight="fill" className="shrink-0" aria-hidden /> : <WifiSlash size={14} weight="fill" className="shrink-0" aria-hidden />}
        {online ? OFFLINE_COPY.bannerOnline : OFFLINE_COPY.bannerOffline}
      </span>
    </div>
  );
}
