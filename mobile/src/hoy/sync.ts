import NetInfo, { addEventListener } from "@react-native-community/netinfo";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useSession } from "../auth/session";
import { flush } from "./flush";
import { loadHoy } from "./load";
import { hoyLink } from "./online";
import { setHoyPoke } from "./poke";
import { hoyGeneration, writeSnapshot } from "./store";

/** While the phone stays online, Hoy on disk is refreshed this often so a habit created on the web is there if the signal drops. */
export const HOY_REFRESH_MS = 12_000;

/**
 * While `isConnected` is true: flush, and only if that finished (the queue emptied or only discarded),
 * replace the snapshot. `false` is offline. `null` neither flushes nor deletes. A flush that stops
 * halfway leaves the snapshot alone. Returning to the app while online refreshes the same way, so
 * Hoy taken offline still matches what the web just saved.
 */
export function HoySync() {
  const userId = useSession().session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let cancel = false;
    let running = false;
    let connected = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const later = () => {
      if (retry) clearTimeout(retry);
      retry = setTimeout(() => go(true), 4000);
    };
    const go = (state: { isConnected: boolean | null; isInternetReachable?: boolean | null } | boolean | null) => {
      const link = typeof state === "object" && state !== null ? hoyLink(state) : state;
      connected = link === true;
      if (link !== true || cancel || running) return;
      if (retry) {
        clearTimeout(retry);
        retry = null;
      }
      running = true;
      const gen = hoyGeneration();
      void (async () => {
        try {
          const result = await flush(userId);
          if (cancel || gen !== hoyGeneration()) return;
          if (!result.finished) {
            later();
            return;
          }
          const next = await loadHoy(userId);
          if (cancel || gen !== hoyGeneration() || !next) return;
          writeSnapshot(next);
        } catch {
          later();
        } finally {
          running = false;
        }
      })();
    };
    setHoyPoke(() => go(connected ? true : null));
    const unsubscribe = addEventListener((state) => go(state));
    void NetInfo.fetch().then((now) => go(now));
    const tick = setInterval(() => {
      if (connected) go(true);
    }, HOY_REFRESH_MS);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void NetInfo.fetch().then((now) => go(now));
    });
    return () => {
      cancel = true;
      setHoyPoke(null);
      if (retry) clearTimeout(retry);
      clearInterval(tick);
      unsubscribe();
      app.remove();
    };
  }, [userId]);
  return null;
}
