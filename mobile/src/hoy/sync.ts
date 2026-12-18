import { addEventListener } from "@react-native-community/netinfo";
import { useEffect } from "react";
import { useSession } from "../auth/session";
import { flush } from "./flush";
import { loadHoy } from "./load";
import { hoyGeneration, writeSnapshot } from "./store";

/**
 * While `isConnected` is true: flush, and only if that finished (the queue emptied or only discarded),
 * replace the snapshot. `false` is offline. `null` neither flushes nor deletes. A flush that stops
 * halfway leaves the snapshot alone.
 */
export function HoySync() {
  const userId = useSession().session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let cancel = false;
    let running = false;
    const go = (connected: boolean | null) => {
      if (connected !== true || cancel || running) return;
      running = true;
      const gen = hoyGeneration();
      void (async () => {
        try {
          const result = await flush(userId);
          if (cancel || gen !== hoyGeneration() || !result.finished) return;
          const next = await loadHoy(userId);
          if (cancel || gen !== hoyGeneration() || !next) return;
          writeSnapshot(next);
        } catch {
          // the snapshot stays; the next online event tries again
        } finally {
          running = false;
        }
      })();
    };
    const unsubscribe = addEventListener((state) => go(state.isConnected));
    return () => {
      cancel = true;
      unsubscribe();
    };
  }, [userId]);
  return null;
}
