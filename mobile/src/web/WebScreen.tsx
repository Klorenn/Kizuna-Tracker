import NetInfo from "@react-native-community/netinfo";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Linking } from "react-native";
import type { WebView } from "react-native-webview";
import { useLogout } from "../auth/use-logout";
import { hoyLink } from "../hoy/online";
import { pokeHoySync } from "../hoy/poke";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";
import { backScript, createBackCoordinator } from "./back-coordinator";
import { requestWebSession } from "./handoff";
import { nativeUserAgentName } from "./policy";
import { useWebHandoff } from "./use-web-handoff";
import { readShellDocument, saveShellDocument } from "./shell-store";
import { clearWebLinked, isWebLinked, markWebLinked, rememberLastShellUrl, wasWebLinked } from "./web-session-state";
import { useSession } from "../auth/session";
import { WebScreenView } from "./WebScreenView";

/** The whole web app in one full-screen WebView, signed in through the one-time handoff link (or the live web session). */
export function WebScreen({ path }: { path: string }) {
  const router = useRouter();
  const logout = useLogout();
  const webRef = useRef<WebView | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);

  const request = useCallback(async (p: string) => {
    const { data } = await supabase().auth.getSession();
    const jwt = data.session?.access_token;
    return jwt ? requestWebSession(env().apiUrl, jwt, p) : ({ ok: false, reason: "unauthorized" } as const);
  }, []);
  const origin = env().apiUrl;
  const readShell = useCallback((url: string) => readShellDocument(url, origin), [origin]);
  const onShellDocument = useCallback((url: string, html: string) => saveShellDocument(url, origin, html), [origin]);
  const userId = useSession().session?.user.id ?? "";
  const [offlineNow, setOfflineNow] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const apply = (state: { isConnected: boolean | null; isInternetReachable?: boolean | null }) => {
      if (!alive) return;
      const link = hoyLink(state);
      if (link !== null) setOfflineNow(link === false);
    };
    void NetInfo.fetch().then(apply);
    const sub = NetInfo.addEventListener(apply);
    return () => {
      alive = false;
      sub();
    };
  }, []);
  const { state, onLoginLanding, onWebSignedOut, onPage, retry } = useWebHandoff(path, {
    request,
    hold: offlineNow === null,
    offlineNow: offlineNow === true,
    // the WebView already holds this user's web session: no new handoff (each one mints a session on the server)
    direct: () => (isWebLinked(userId) ? `${env().apiUrl}${path}` : null),
    // no network: the tab that was asked for, from the copy saved on this phone
    offline: () => (wasWebLinked(userId) || isWebLinked(userId) ? `${env().apiUrl}${path}` : null),
    onLinked: () => markWebLinked(userId),
    onStale: clearWebLinked,
  });

  // the native session is not valid (refresh failed): the native login, never a web login
  useEffect(() => {
    if (state.kind === "unauthenticated") router.replace("/login");
  }, [state.kind, router]);

  // Android back: the page closes its top sheet first; only when it did not (or did not answer) does back go back in the web, then leave
  const canGoBackRef = useRef(false);
  canGoBackRef.current = canGoBack;
  const leave = useRef(() => {});
  leave.current = () => (router.canGoBack() ? router.back() : BackHandler.exitApp());
  const [backBridge] = useState(() =>
    createBackCoordinator({
      ask: (id) => {
        const web = webRef.current;
        if (!web) return false;
        web.injectJavaScript(backScript(id));
        return true;
      },
      fallback: () => (canGoBackRef.current ? webRef.current?.goBack() : leave.current()),
    }),
  );
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => backBridge.press());
    return () => {
      sub.remove();
      backBridge.dispose();
    };
  }, [backBridge]);

  return (
    <WebScreenView
      state={state}
      origin={origin}
      userAgentName={nativeUserAgentName(Constants.expoConfig?.version)}
      webRef={webRef}
      onRetry={retry}
      onExternal={(url) => void Linking.openURL(url).catch(() => undefined)}
      onPair={(url) => void Linking.openURL(url).catch(() => undefined)}
      onNative={(href) => router.replace(href as never)}
      onLoginLanding={onLoginLanding}
      onSignedOut={() => onWebSignedOut() || void logout()}
      onNavigate={(url) => {
        rememberLastShellUrl(url, origin);
        onPage();
        try {
          const pathname = new URL(url).pathname;
          if (pathname === "/") {
            pokeHoySync();
            // leaving a tab for Hoy while offline: native Hoy, so a check still works
            if (path.split("?")[0] !== "/") {
              void NetInfo.fetch().then((state) => {
                if (hoyLink(state) === false) router.replace("/");
              });
            }
          }
        } catch {
          // a bad URL is already refused by the WebView policy
        }
      }}
      onCanGoBack={setCanGoBack}
      onBackReply={backBridge.reply}
      readShell={readShell}
      onShellDocument={onShellDocument}
      deviceOffline={offlineNow === true || (state.kind === "ready" && state.offline === true)}
    />
  );
}
