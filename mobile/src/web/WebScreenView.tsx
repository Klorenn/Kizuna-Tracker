import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref, type RefObject } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import type { AndroidWebViewProps, WebViewErrorEvent, WebViewMessageEvent } from "react-native-webview/lib/WebViewTypes";
import { useTheme } from "../theme/ThemeProvider";
import type { HandoffState } from "./use-web-handoff";
import { decideNavigation, isExpiredLanding, isWebSignedOut, parseBackReply } from "./policy";
import { SHELL_CAPTURE_JS, SHELL_WARM_JS, createShellAssembler, parseShellChunk } from "./shell-document";

// The package types intersect the iOS, Android and Windows props, which makes literal props (false, "never") unassignable;
// the app is Android only, so the component is typed by its Android props.
const AppWebView = WebView as unknown as ComponentType<AndroidWebViewProps & { ref?: Ref<WebView> }>;

/** Wait before goBack on a post-load error: SW / HTTP cache may still win a brief race with onError. */
export const SOFT_FAIL_GRACE_MS = 300;

/**
 * Android emits onPageFinished and then onReceivedError for the same failed navigation.
 * A finish is a real paint only if no error arrives in this window.
 */
export const PAINT_CONFIRM_MS = 50;

type Props = {
  state: HandoffState;
  origin: string;
  userAgentName: string;
  webRef?: RefObject<WebView | null>;
  onRetry: () => void;
  onExternal: (url: string) => void;
  onPair: (url: string) => void;
  onNative: (href: string) => void;
  onLoginLanding: () => void;
  onSignedOut: () => void;
  /** every same-origin navigation (the registration screen watches for the end of the flow) */
  onNavigate?: (url: string) => void;
  /** Android back: lets the container call goBack */
  onCanGoBack?: (can: boolean) => void;
  /** the page's answer to the back button (validated: exact shape, our origin) */
  onBackReply?: (reply: { id: number; handled: boolean }) => void;
  /** saved shell HTML for a URL, used when the network cannot open that page */
  readShell?: (url: string) => string | null;
  /** a confirmed paint posted its document; kept on the device for the next offline open */
  onShellDocument?: (url: string, html: string) => void;
  /** NetInfo says the phone cannot reach the internet: tab taps must hard-navigate to the saved copy */
  deviceOffline?: boolean;
};

const MESSAGE: Partial<Record<HandoffState["kind"], { title: string; body?: string }>> = {
  expired: { title: "Sesión web expirada", body: "Vuelve a intentarlo para abrir esta pantalla." },
  offline: { title: "Sin conexión", body: "Conéctate a internet para abrir Kizuna." },
  failed: { title: "No pudimos abrir esta pantalla. Inténtalo de nuevo." },
};

function Message({ copy, onRetry }: { copy: { title: string; body?: string }; onRetry: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>{copy.title}</Text>
      {copy.body ? <Text style={{ color: colors.muted, textAlign: "center" }}>{copy.body}</Text> : null}
      <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.button, { backgroundColor: colors.accent, borderRadius: radius.md }]}>
        <Text style={{ color: colors.onAccent, fontWeight: "600" }}>Reintentar</Text>
      </Pressable>
    </>
  );
}

/**
 * One web screen of the app. It is only ever given the handoff URL of our own origin and refuses every other navigation.
 * The bridge accepts two validated shapes from our origin: the back reply, and a shell-document chunk
 * (saved on the device so the next offline open does not depend on the service worker). The app injects
 * only the back call, when the button is pressed, and the shell capture after a confirmed paint.
 * No file access, no mixed content, no extra windows.
 */
export function WebScreenView({ state, origin, userAgentName, webRef, onRetry, onExternal, onPair, onNative, onLoginLanding, onSignedOut, onNavigate, onCanGoBack, onBackReply, readShell, onShellDocument, deviceOffline = false }: Props) {
  const { colors } = useTheme();
  // the page failed to load (no network): the WebView stays mounted underneath, so its history survives the retry
  const [loadFailed, setLoadFailed] = useState(false);
  // a network error swapped the document for the copy saved on this phone
  const [fallback, setFallback] = useState<{ baseUrl: string; html: string } | null>(null);
  // no page has loaded yet: a reload() would drop the handoff's X-Kizuna-Native header (the server answers 403), so retry asks the parent
  const loaded = useRef(false);
  const httpFailed = useRef(false);
  // this document navigation already painted (cache / network won): a late onError must not goBack
  const navOk = useRef(false);
  // a shell page has painted in this WebView at least once (a later failed nav goes back instead of a fatal screen)
  const painted = useRef(false);
  const warmed = useRef(false);
  const softFailTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paintGen = useRef(0);
  const assembler = useRef(createShellAssembler());
  // the page the user is on, and a key that remounts the WebView when its renderer died (a dead one never recovers by itself)
  const lastUrl = useRef<string | null>(null);
  const [instance, setInstance] = useState(0);
  // Android can keep a stale WebView surface after a client navigation: the page is right, the top of Hoy is not painted.
  const [surface, setSurface] = useState(0);
  // Hiding the WebView for a frame forces Android to composite the top of Hoy again.
  const [cover, setCover] = useState(false);
  const redrawTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const coverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redraw = () => {
    setSurface((n) => n + 1);
    setCover(true);
    if (coverTimer.current) clearTimeout(coverTimer.current);
    coverTimer.current = setTimeout(() => {
      coverTimer.current = null;
      setCover(false);
    }, 48);
    webRef?.current?.injectJavaScript?.(
      "document.documentElement.style.transform='translateZ(0)';requestAnimationFrame(function(){document.documentElement.style.transform='';window.dispatchEvent(new Event('resize'));});true;",
    );
  };
  const redrawSoon = () => {
    redraw();
    for (const timer of redrawTimers.current) clearTimeout(timer);
    redrawTimers.current = [120, 400, 1000, 2000, 4000].map((ms) => setTimeout(redraw, ms));
  };
  const handoffUrl = state.kind === "ready" ? state.url : null;
  const offlineBoot = state.kind === "ready" && state.offline === true;
  // handoff needs the native header; a direct / offline load must not send it — extra headers on Android
  // can skip the service worker and fail hard with no network even when Hoy is cached
  const isHandoff = Boolean(handoffUrl?.includes("/auth/native-handoff?"));
  const clearSoftFail = () => {
    if (softFailTimer.current != null) {
      clearTimeout(softFailTimer.current);
      softFailTimer.current = null;
    }
  };
  const clearPaint = () => {
    if (paintTimer.current != null) {
      clearTimeout(paintTimer.current);
      paintTimer.current = null;
    }
  };
  useEffect(() => () => {
    clearSoftFail();
    clearPaint();
    for (const timer of redrawTimers.current) clearTimeout(timer);
    if (coverTimer.current) clearTimeout(coverTimer.current);
  }, []);
  const redrawSoonRef = useRef(redrawSoon);
  redrawSoonRef.current = redrawSoon;
  const markOffline = () => {
    webRef?.current?.injectJavaScript?.(`window.__KIZUNA_OFFLINE__=${deviceOffline ? "true" : "false"};true;`);
  };
  const markOfflineRef = useRef(markOffline);
  markOfflineRef.current = markOffline;
  useEffect(() => {
    markOfflineRef.current();
  }, [deviceOffline]);
  useEffect(() => {
    const app = AppState.addEventListener("change", (next) => {
      if (next === "active") redrawSoonRef.current();
    });
    return () => app.remove();
  }, []);
  // Fast Refresh can drop the uncover timer and leave the WebView invisible.
  useEffect(() => {
    if (!cover) return;
    const failsafe = setTimeout(() => setCover(false), 200);
    return () => clearTimeout(failsafe);
  }, [cover]);
  // offline cold start: open the saved document directly, so the WebView never requests the network and never shows its error page
  const doc = useMemo(() => {
    if (fallback) return fallback;
    if (!offlineBoot || !handoffUrl || isHandoff || !readShell) return null;
    const html = readShell(handoffUrl);
    return html ? { baseUrl: handoffUrl, html } : null;
  }, [fallback, offlineBoot, handoffUrl, isHandoff, readShell]);
  const source = useMemo(() => {
    if (!handoffUrl) return undefined;
    if (doc) return { html: doc.html, baseUrl: doc.baseUrl };
    const uri = lastUrl.current ?? handoffUrl;
    return isHandoff ? { uri, headers: { "X-Kizuna-Native": "1" } } : { uri };
  }, [handoffUrl, instance, isHandoff, doc]);
  const onRendererGone = () => {
    // before any page loaded the link is spent (one-time): ask the parent for a fresh one; later the session cookies carry the page
    if (!loaded.current || !lastUrl.current) onRetry();
    else setInstance((n) => n + 1);
  };

  if (state.kind === "ready") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: surface % 2 === 0 ? 0 : 1 }}>
      <AppWebView
        key={instance}
        ref={webRef}
        source={source!}
        androidLayerType="hardware"
        cacheEnabled
        // Online direct loads must not reuse yesterday's Hoy: after a native offline check-in the cached page is stale.
        cacheMode={offlineBoot ? "LOAD_CACHE_ELSE_NETWORK" : "LOAD_DEFAULT"}
        overScrollMode="never"
        nestedScrollEnabled
        textZoom={100}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        onRenderProcessGone={onRendererGone}
        // "*" on purpose: with a narrower list the library opens non-matching urls with Linking itself, skipping the policy below
        originWhitelist={["*"]}
        applicationNameForUserAgent={userAgentName}
        javaScriptEnabled
        domStorageEnabled
        geolocationEnabled
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        onShouldStartLoadWithRequest={(req) => {
          const d = decideNavigation(req.url, origin);
          if (d.action === "allow") return true;
          if (d.action === "external") onExternal(d.url);
          else if (d.action === "pair") onPair(d.url);
          else if (d.action === "native") onNative(d.href);
          return false;
        }}
        onMessage={(e: WebViewMessageEvent) => {
          const back = parseBackReply(e.nativeEvent.data, e.nativeEvent.url, origin);
          if (back) {
            onBackReply?.(back);
            return;
          }
          const chunk = parseShellChunk(e.nativeEvent.data, e.nativeEvent.url, origin);
          if (!chunk) return;
          const html = assembler.current(chunk);
          if (html) onShellDocument?.(chunk.url, html);
        }}
        onNavigationStateChange={(nav) => {
          if (decideNavigation(nav.url, origin).action === "allow" && !isExpiredLanding(nav.url, origin) && !isWebSignedOut(nav.url, origin)) lastUrl.current = nav.url;
          if (isExpiredLanding(nav.url, origin)) onLoginLanding();
          else if (isWebSignedOut(nav.url, origin)) onSignedOut();
          else onNavigate?.(nav.url);
          onCanGoBack?.(Boolean((nav as { canGoBack?: boolean }).canGoBack));
          redrawSoon();
        }}
        onLoadStart={() => {
          httpFailed.current = false;
          navOk.current = false;
          paintGen.current += 1;
          clearSoftFail();
          clearPaint();
        }}
        onError={(e: WebViewErrorEvent) => {
          // a confirmed paint already won this navigation: a late onError must not cover it or go back
          if (navOk.current) return;
          paintGen.current += 1;
          clearPaint();
          navOk.current = false;
          const failUrl = e.nativeEvent?.url || lastUrl.current || handoffUrl || "";
          const saved = failUrl && readShell ? readShell(failUrl) : null;
          // the copy we are already showing failed too: don't swap it for itself
          if (saved && doc?.baseUrl !== failUrl) {
            setFallback({ baseUrl: failUrl, html: saved });
            setLoadFailed(false);
            return;
          }
          // never painted: fatal overlay. The Android error page stays underneath, covered.
          if (!painted.current) {
            loaded.current = false;
            setLoadFailed(true);
            return;
          }
          // a later navigation missed the cache: step back to the page that was open
          clearSoftFail();
          softFailTimer.current = setTimeout(() => {
            softFailTimer.current = null;
            if (!navOk.current) webRef?.current?.goBack();
          }, SOFT_FAIL_GRACE_MS);
        }}
        onHttpError={(e) => {
          const { statusCode, url } = e.nativeEvent;
          // only the first (handoff / direct) page: a 4xx/5xx of a sub-resource or later in the session is the web's own
          if (!loaded.current && statusCode >= 400 && url === state.url) {
            httpFailed.current = true;
            setLoadFailed(true);
          }
        }}
        onLoad={() => {
          if (httpFailed.current) return;
          // finish is not a paint yet: Android sends this and then onError for a failed load
          loaded.current = true;
          clearSoftFail();
          const gen = paintGen.current;
          clearPaint();
          paintTimer.current = setTimeout(() => {
            paintTimer.current = null;
            if (paintGen.current !== gen) return;
            painted.current = true;
            navOk.current = true;
            setLoadFailed(false);
            webRef?.current?.injectJavaScript?.(SHELL_CAPTURE_JS);
            markOfflineRef.current();
            if (!warmed.current && !offlineBoot) {
              warmed.current = true;
              webRef?.current?.injectJavaScript?.(SHELL_WARM_JS);
            }
            redrawSoon();
          }, PAINT_CONFIRM_MS);
        }}
        style={{ flex: 1, backgroundColor: colors.bg, opacity: cover ? 0 : surface % 2 === 0 ? 1 : 0.99, marginTop: surface % 2 === 0 ? 0 : 1 }}
      />
      {loadFailed ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.bg }]}>
          <Message copy={MESSAGE.offline!} onRetry={() => {
              setLoadFailed(false);
              if (loaded.current) webRef?.current?.reload();
              else onRetry();
            }} />
        </View>
      ) : null}
      </View>
    );
  }
  if (state.kind === "loading" || state.kind === "unauthenticated") {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <Message copy={MESSAGE[state.kind]!} onRetry={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 16, fontWeight: "600", textAlign: "center" },
  button: { paddingHorizontal: 18, paddingVertical: 12, marginTop: 4 },
});
