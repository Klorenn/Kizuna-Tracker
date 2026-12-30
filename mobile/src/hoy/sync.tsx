import NetInfo, { addEventListener } from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useSession } from "../auth/session";
import { syncHoy } from "./engine";
import { hoyLink, type HoyNetState } from "./online";
import { setHoyPoke } from "./poke";
import { readOutbox, subscribeHoy } from "./store";

/** While the app is open and online, Hoy is read again this often. */
export const HOY_REFRESH_MS = 60_000;
/** After a sync that could not finish, the wait before trying again. */
const RETRY_MS = 4_000;

/**
 * When Hoy syncs with the app open: at start, when the network comes back, when the app returns to the front, right after
 * a tap, on demand (pull to refresh), and every minute. Offline or undecided, nothing is sent.
 */
export function HoySync() {
  const userId = useSession().session?.user.id;
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let online = false;
    let active = AppState.currentState !== "background";
    let retry: ReturnType<typeof setTimeout> | null = null;
    const go = () => {
      if (cancelled || !online || !active) return;
      if (retry) clearTimeout(retry);
      retry = null;
      const sending = (readOutbox(userId)?.ops.length ?? 0) > 0;
      void syncHoy(userId).then((result) => {
        // what was sent changes the other screens: each reads again when it comes to the front
        if (!cancelled && sending && result === "done") void client.invalidateQueries({ refetchType: "none" });
        if (!cancelled && result !== "done") retry = setTimeout(go, RETRY_MS);
      });
    };
    const onNet = (state: HoyNetState) => {
      const was = online;
      online = hoyLink(state) === true;
      if (online && !was) go();
    };
    setHoyPoke(go);
    const stopNet = addEventListener(onNet);
    void NetInfo.fetch().then(onNet);
    const stopTaps = subscribeHoy(() => {
      // a queued op that never left the phone: a new tap
      if (readOutbox(userId)?.ops.some((op) => !op.tried)) go();
    });
    const tick = setInterval(go, HOY_REFRESH_MS);
    const app = AppState.addEventListener("change", (state) => {
      active = state !== "background";
      if (state === "active") void NetInfo.fetch().then((now) => (onNet(now), go()));
    });
    return () => {
      cancelled = true;
      setHoyPoke(null);
      if (retry) clearTimeout(retry);
      clearInterval(tick);
      stopNet();
      stopTaps();
      app.remove();
    };
  }, [userId, client]);
  return null;
}
