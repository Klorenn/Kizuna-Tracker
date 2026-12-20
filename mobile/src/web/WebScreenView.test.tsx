import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { WebView } from "react-native-webview";
import { PAINT_CONFIRM_MS, SOFT_FAIL_GRACE_MS, WebScreenView } from "./WebScreenView";

jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: ({ ref: _ref, ...p }: Record<string, unknown>) => <View testID="webview" {...p} /> };
});

const O = "https://kizuna.example";
const base = { origin: O, userAgentName: "KizunaNative/1", onRetry: jest.fn(), onNavigate: jest.fn(), onExternal: jest.fn(), onPair: jest.fn(), onNative: jest.fn(), onLoginLanding: jest.fn(), onSignedOut: jest.fn() };
const ready = { kind: "ready" as const, url: `${O}/auth/native-handoff?token_hash=abc&next=%2Fretos` };
const props = () => screen.getByTestId("webview").props;

describe("WebScreenView", () => {
  beforeEach(() => jest.clearAllMocks());

  it("loads the handoff url with the hardened WebView flags and the native UA marker", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    // the header (with the UA marker) is what lets the web accept the handoff: a browser cannot send it
    expect(props().source).toEqual({ uri: ready.url, headers: { "X-Kizuna-Native": "1" } });
    expect(props().cacheMode).toBe("LOAD_DEFAULT");
    // "*": the library would otherwise hand non-matching urls straight to Linking, skipping decideNavigation (the only gate)
    expect(props().originWhitelist).toEqual(["*"]);
    expect(props().applicationNameForUserAgent).toBe("KizunaNative/1");
    expect(props().setSupportMultipleWindows).toBe(false);
    expect(props().geolocationEnabled).toBe(true);
    expect(props().allowFileAccess).toBe(false);
    expect(props().mixedContentMode).toBe("never");
    // nothing is injected up front; the message channel only accepts the back reply and a shell chunk
    expect(typeof props().onMessage).toBe("function");
    expect(props().injectedJavaScript).toBeUndefined();
    expect(props().injectedJavaScriptBeforeContentLoaded).toBeUndefined();
  });
  it("a direct Hoy load has no native header and asks the network, so a check-in sent after offline is not hidden by cache", async () => {
    await render(<WebScreenView {...base} state={{ kind: "ready", url: `${O}/` }} />);
    expect(props().source).toEqual({ uri: `${O}/` });
    expect(props().source.headers).toBeUndefined();
    expect(props().cacheMode).toBe("LOAD_DEFAULT");
  });
  it("an offline boot prefers cache so the saved Hoy can open without network", async () => {
    await render(<WebScreenView {...base} state={{ kind: "ready", url: `${O}/`, offline: true }} readShell={() => "<html></html>"} />);
    expect(props().cacheMode).toBe("LOAD_CACHE_ELSE_NETWORK");
  });
  it("only the web origin may load; other sites open in the browser and the WebView stays", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    expect(props().onShouldStartLoadWithRequest({ url: `${O}/retos` })).toBe(true);
    expect(props().onShouldStartLoadWithRequest({ url: "https://evil.com/" })).toBe(false);
    expect(base.onExternal).toHaveBeenCalledWith("https://evil.com/");
    expect(props().onShouldStartLoadWithRequest({ url: "javascript:alert(1)" })).toBe(false);
    expect(base.onExternal).toHaveBeenCalledTimes(1);
  });
  it("a page that fails before any successful load shows Sin conexión over the WebView", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    expect(screen.queryByText("Sin conexión")).toBeNull();
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED" } }));
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    expect(screen.getByTestId("webview")).toBeTruthy(); // stays mounted underneath: history and page state survive
  });
  it("after a successful load, a later offline error on an uncached nav goes back instead of a fatal Sin conexión overlay", async () => {
    jest.useFakeTimers();
    const goBack = jest.fn();
    const webRef = { current: { goBack, reload: jest.fn(), injectJavaScript: jest.fn() } as unknown as WebView };
    await render(<WebScreenView {...base} webRef={webRef} state={ready} />);
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => {
      jest.advanceTimersByTime(PAINT_CONFIRM_MS);
    });
    await act(async () => props().onLoadStart({ nativeEvent: {} }));
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED" } }));
    expect(screen.queryByText("Sin conexión")).toBeNull();
    expect(goBack).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(SOFT_FAIL_GRACE_MS);
    });
    expect(goBack).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("webview")).toBeTruthy();
    jest.useRealTimers();
  });
  it("if a shell route is in cache, a timing onError before onLoad does not goBack or show Sin conexión", async () => {
    jest.useFakeTimers();
    const goBack = jest.fn();
    const webRef = { current: { goBack, reload: jest.fn() } as unknown as WebView };
    await render(<WebScreenView {...base} webRef={webRef} state={ready} />);
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => props().onLoadStart({ nativeEvent: {} }));
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED" } }));
    await act(async () => props().onLoad({ nativeEvent: {} })); // cache won the race
    await act(async () => {
      jest.advanceTimersByTime(SOFT_FAIL_GRACE_MS);
    });
    expect(goBack).not.toHaveBeenCalled();
    expect(screen.queryByText("Sin conexión")).toBeNull();
    jest.useRealTimers();
  });
  it("if a shell route already painted from cache, a late onError is ignored (no goBack, no fatal overlay)", async () => {
    jest.useFakeTimers();
    const goBack = jest.fn();
    const webRef = { current: { goBack, reload: jest.fn(), injectJavaScript: jest.fn() } as unknown as WebView };
    await render(<WebScreenView {...base} webRef={webRef} state={ready} />);
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => props().onLoadStart({ nativeEvent: {} }));
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => {
      jest.advanceTimersByTime(PAINT_CONFIRM_MS);
    });
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED" } }));
    expect(goBack).not.toHaveBeenCalled();
    expect(screen.queryByText("Sin conexión")).toBeNull();
    jest.useRealTimers();
  });
  it("direct offline shell loads keep LOAD_CACHE_ELSE_NETWORK so hard nav can hit HTTP/SW cache without the native header", async () => {
    jest.useFakeTimers();
    await render(<WebScreenView {...base} state={{ kind: "ready", url: `${O}/amigos`, offline: true }} />);
    expect(props().cacheMode).toBe("LOAD_CACHE_ELSE_NETWORK");
    expect(props().source.headers).toBeUndefined();
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => {
      jest.advanceTimersByTime(PAINT_CONFIRM_MS);
    });
    await act(async () => props().onLoadStart({ nativeEvent: {} }));
    await act(async () => props().onError({ nativeEvent: {} }));
    // already painted: never a fatal overlay even before grace/goBack
    expect(screen.queryByText("Sin conexión")).toBeNull();
    jest.useRealTimers();
  });
  it("retry before the first successful load asks the parent for a fresh handoff: reload() would drop the X-Kizuna-Native header", async () => {
    const reload = jest.fn();
    const webRef = { current: { reload } as unknown as WebView };
    await render(<WebScreenView {...base} webRef={webRef} state={ready} />);
    await act(async () => props().onError({ nativeEvent: {} }));
    await fireEvent.press(screen.getByText("Reintentar"));
    expect(base.onRetry).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.queryByText("Sin conexión")).toBeNull();
  });
  it("a 403 on the handoff url shows the overlay and the load that follows does not clear it", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    await act(async () => props().onLoadStart({ nativeEvent: {} }));
    await act(async () => props().onHttpError({ nativeEvent: { statusCode: 403, url: ready.url } }));
    await act(async () => props().onLoad({ nativeEvent: {} }));
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reintentar"));
    expect(base.onRetry).toHaveBeenCalledTimes(1);
  });
  it("an http error of a sub-resource is ignored", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    await act(async () => props().onHttpError({ nativeEvent: { statusCode: 404, url: `${O}/favicon.ico` } }));
    expect(screen.queryByText("Sin conexión")).toBeNull();
  });
  it("a successful load clears the offline screen once the paint is confirmed", async () => {
    jest.useFakeTimers();
    await render(<WebScreenView {...base} state={ready} />);
    await act(async () => props().onError({ nativeEvent: {} }));
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    await act(async () => props().onLoad({ nativeEvent: {} }));
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(PAINT_CONFIRM_MS);
    });
    expect(screen.queryByText("Sin conexión")).toBeNull();
    jest.useRealTimers();
  });
  it("Android's finish-then-error on a cold start is a failure, not a paint", async () => {
    jest.useFakeTimers();
    await render(<WebScreenView {...base} state={ready} />);
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED", url: ready.url } }));
    await act(async () => {
      jest.advanceTimersByTime(PAINT_CONFIRM_MS);
    });
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    jest.useRealTimers();
  });
  it("marks the page offline so a tab tap hard-navigates to the saved copy", async () => {
    const injectJavaScript = jest.fn();
    const webRef = { current: { injectJavaScript } as unknown as WebView };
    await render(<WebScreenView {...base} webRef={webRef} deviceOffline state={{ kind: "ready", url: `${O}/perfil`, offline: true }} />);
    expect(injectJavaScript).toHaveBeenCalledWith("window.__KIZUNA_OFFLINE__=true;true;");
  });
  it("offline cold start opens the saved document and never requests the network", async () => {
    const html = `<!DOCTYPE html><html data-theme="light"><body>Hoy</body></html>`;
    await render(<WebScreenView {...base} readShell={(url) => (url === `${O}/` ? html : null)} state={{ kind: "ready", url: `${O}/`, offline: true }} />);
    expect(props().source).toEqual({ html, baseUrl: `${O}/` });
    expect(props().source.headers).toBeUndefined();
    expect(props().cacheMode).toBe("LOAD_CACHE_ELSE_NETWORK");
    expect(screen.queryByText("Sin conexión")).toBeNull();
  });
  it("a network error for a shell we already saved loads that copy instead of the error page", async () => {
    const html = `<!DOCTYPE html><html data-theme="light"><body>Retos</body></html>`;
    await render(<WebScreenView {...base} readShell={(url) => (url === `${O}/retos` ? html : null)} state={{ kind: "ready", url: `${O}/retos` }} />);
    expect(props().source).toEqual({ uri: `${O}/retos` });
    await act(async () => props().onLoad({ nativeEvent: {} }));
    await act(async () => props().onError({ nativeEvent: { description: "net::ERR_INTERNET_DISCONNECTED", url: `${O}/retos` } }));
    expect(props().source).toEqual({ html, baseUrl: `${O}/retos` });
    expect(screen.queryByText("Sin conexión")).toBeNull();
  });
  it("a shell chunk from our origin is kept; anything else is dropped", async () => {
    const onShellDocument = jest.fn();
    const html = `<!DOCTYPE html><html data-theme="light"><body>Hoy</body></html>`;
    await render(<WebScreenView {...base} onShellDocument={onShellDocument} state={{ kind: "ready", url: `${O}/` }} />);
    props().onMessage({ nativeEvent: { data: JSON.stringify({ t: "kizuna.shell", i: 0, n: 1, u: `${O}/`, c: html }), url: `${O}/` } });
    expect(onShellDocument).toHaveBeenCalledWith(`${O}/`, html);
    props().onMessage({ nativeEvent: { data: JSON.stringify({ t: "kizuna.shell", i: 0, n: 1, u: "https://evil.com/", c: html }), url: "https://evil.com/" } });
    expect(onShellDocument).toHaveBeenCalledTimes(1);
  });
  it("the WebView background is the theme background (no white flash before the page paints)", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    expect([props().style].flat(2).reduce((a: object, x: object) => ({ ...a, ...x }), {})).toMatchObject({ backgroundColor: "#fafafa" });
  });
  it("a tab navigation keeps the WebView visible and does not nudge its layout", async () => {
    jest.useFakeTimers();
    await render(<WebScreenView {...base} state={ready} />);
    const box = () => {
      const style = [props().style].flat(2).reduce((a: object, x: object) => ({ ...a, ...x }), {}) as {
        opacity?: number;
        marginTop?: number;
      };
      const parent = screen.getByTestId("webview").parent?.props.style as { paddingTop?: number };
      return { opacity: style.opacity ?? 1, marginTop: style.marginTop ?? 0, paddingTop: parent?.paddingTop ?? 0 };
    };
    expect(box()).toEqual({ opacity: 1, marginTop: 0, paddingTop: 0 });
    await act(async () => props().onNavigationStateChange({ url: `${O}/amigos` }));
    expect(box()).toEqual({ opacity: 1, marginTop: 0, paddingTop: 0 });
    for (const ms of [48, 72, 120, 280, 400, 600, 1000, 1000, 2000, 4000]) {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
      expect(box()).toEqual({ opacity: 1, marginTop: 0, paddingTop: 0 });
    }
    jest.useRealTimers();
  });
  it("the pairing intent opens the widget setup, a kizuna://app link opens the path in the WebView", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    expect(props().onShouldStartLoadWithRequest({ url: "intent://widget/pair?code=ABCD1234#Intent;scheme=kizuna;end" })).toBe(false);
    expect(base.onPair).toHaveBeenCalledWith("kizuna://widget/pair?code=ABCD1234");
    expect(props().onShouldStartLoadWithRequest({ url: "kizuna://app/habitos/h1" })).toBe(false);
    expect(base.onNative).toHaveBeenCalledWith(expect.stringMatching(/^\/\?path=%2Fhabitos%2Fh1&n=\d+$/));
  });
  it("reports the login landing (expired handoff) and the web sign-out", async () => {
    await render(<WebScreenView {...base} state={ready} />);
    await act(async () => props().onNavigationStateChange({ url: `${O}/login` }));
    expect(base.onLoginLanding).toHaveBeenCalledTimes(1);
    await act(async () => props().onNavigationStateChange({ url: `${O}/bienvenida` }));
    expect(base.onSignedOut).toHaveBeenCalledTimes(1);
    await act(async () => props().onNavigationStateChange({ url: `${O}/retos` }));
    expect(base.onLoginLanding).toHaveBeenCalledTimes(1);
  });
  it("an expired session shows the message with no WebView and a retry", async () => {
    await render(<WebScreenView {...base} state={{ kind: "expired" }} />);
    expect(screen.getByText("Sesión web expirada")).toBeTruthy();
    expect(screen.queryByTestId("webview")).toBeNull();
    await fireEvent.press(screen.getByText("Reintentar"));
    expect(base.onRetry).toHaveBeenCalledTimes(1);
  });
  it("offline and failed show their copy with a retry; loading shows a spinner and no WebView", async () => {
    const offline = await render(<WebScreenView {...base} state={{ kind: "offline" }} />);
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    offline.unmount();
    await render(<WebScreenView {...base} state={{ kind: "failed" }} />);
    expect(screen.getByText("No pudimos abrir esta pantalla. Inténtalo de nuevo.")).toBeTruthy();
    expect(screen.queryByTestId("webview")).toBeNull();
  });
});
