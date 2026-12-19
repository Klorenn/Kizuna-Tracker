import NetInfo, { addEventListener } from "@react-native-community/netinfo";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { safeInternalPath } from "@/lib/safe-internal-path";
import { useSession } from "../../src/auth/session";
import { HoyScreen } from "../../src/hoy/HoyScreen";
import { hoyLink } from "../../src/hoy/online";
import { readSnapshot } from "../../src/hoy/store";
import { WebScreen } from "../../src/web/WebScreen";

/**
 * With a network, Hoy is the web, the same screen as the site. A missing path, `/`, or anything unsafe stays on Hoy.
 * Without a network, and only after this phone already saved today's habits, Hoy is the native list so a check still works.
 * Any other safe path (a push, or a tab) is the web.
 */
export default function Home() {
  const { path, n } = useLocalSearchParams<{ path?: string; n?: string }>();
  const safe = safeInternalPath(path);
  if (safe != null && safe.split("?")[0] !== "/") return <WebScreen key={`${safe}|${n ?? ""}`} path={safe} />;
  return <HomeHoy />;
}

function HomeHoy() {
  const userId = useSession().session?.user.id ?? "";
  const [native, setNative] = useState(false);
  useEffect(() => {
    const apply = (state: { isConnected: boolean | null; isInternetReachable?: boolean | null }) => {
      setNative(hoyLink(state) === false && Boolean(userId && readSnapshot(userId)));
    };
    const pull = () => void NetInfo.fetch().then(apply);
    const unsubscribe = addEventListener(apply);
    pull();
    // Airplane mode can take several seconds to reach the NetInfo listener. Polling switches Hoy without that wait.
    const tick = setInterval(pull, 1500);
    const app = AppState.addEventListener("change", (next) => {
      if (next === "active") pull();
    });
    return () => {
      unsubscribe();
      clearInterval(tick);
      app.remove();
    };
  }, [userId]);
  if (native) return <HoyScreen />;
  return <WebScreen path="/" />;
}
