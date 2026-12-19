import { act, render } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { WebScreen } from "./WebScreen";
import { clearWebLinked, clearWebLinkedMemory, lastShellPath, markWebLinked, rememberLastShellUrl } from "./web-session-state";

jest.mock("react-native-mmkv", () => ({
  createMMKV: () => {
    const m = new Map<string, string>();
    return { getString: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => m.delete(k) };
  },
}));

const mockReplace = jest.fn();
const mockLogout = jest.fn();
const mockGoBack = jest.fn();
const mockInject = jest.fn();
const mockRouterBack = jest.fn();
let mockCanRouterBack = false;
let mockView: Record<string, any> = {};
let mockHandoff: unknown = { ok: true, url: "https://kizuna.example/auth/native-handoff?token_hash=a&next=%2F" };

jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, back: mockRouterBack, canGoBack: () => mockCanRouterBack }) }));
let mockConnected = true;
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: async () => ({ isConnected: mockConnected }),
    addEventListener: () => () => undefined,
  },
}));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.1.4" } } }));
jest.mock("../auth/use-logout", () => ({ useLogout: () => mockLogout }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "https://kizuna.example" }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "jwt" } } }) } }) }));
jest.mock("./handoff", () => ({ requestWebSession: async () => mockHandoff }));
jest.mock("./WebScreenView", () => ({
  WebScreenView: (p: Record<string, any>) => {
    mockView = p;
    if (p.webRef) p.webRef.current = { goBack: mockGoBack, injectJavaScript: mockInject };
    return null;
  },
}));

const backHandlers: (() => boolean)[] = [];
beforeEach(() => {
  jest.clearAllMocks();
  clearWebLinked();
  mockConnected = true;
  mockHandoff = { ok: true, url: "https://kizuna.example/auth/native-handoff?token_hash=a&next=%2F" };
  backHandlers.length = 0;
  jest.spyOn(BackHandler, "addEventListener").mockImplementation(((_: string, h: () => boolean) => { backHandlers.push(h); return { remove: jest.fn() }; }) as never);
});
const mount = async (path = "/") => {
  await render(<WebScreen path={path} />);
  await act(async () => undefined);
  await act(async () => undefined);
};
const back = () => backHandlers[backHandlers.length - 1]();

describe("WebScreen (the whole app in one WebView)", () => {
  it("opens the requested path through the one-time handoff, with the native UA marker", async () => {
    await mount("/retos");
    expect(mockView.state.kind).toBe("ready");
    expect(mockView.userAgentName).toBe("KizunaNative/1");
    expect(mockView.origin).toBe("https://kizuna.example");
  });
  const idOf = () => Number(/__kizunaBack\(?[^0-9]*?(\d+)/.exec(mockInject.mock.calls.at(-1)![0])![1]);
  it("Android back first asks the page to close its top sheet (injected call, nothing else)", async () => {
    await mount();
    expect(mockView.onBackReply).toEqual(expect.any(Function));
    await act(async () => mockView.onCanGoBack(true));
    expect(back()).toBe(true);
    expect(mockInject).toHaveBeenCalledTimes(1);
    expect(mockInject.mock.calls[0][0]).toContain("window.__kizunaBack");
    await act(async () => mockView.onBackReply({ id: idOf(), handled: true }));
    expect(mockGoBack).not.toHaveBeenCalled();
  });
  it("when the page had no sheet to close, back goes back inside the web while it can", async () => {
    await mount();
    await act(async () => mockView.onCanGoBack(true));
    back();
    await act(async () => mockView.onBackReply({ id: idOf(), handled: false }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockRouterBack).not.toHaveBeenCalled();
  });
  it("no reply in 150 ms falls back too", async () => {
    jest.useFakeTimers();
    try {
      await mount();
      await act(async () => mockView.onCanGoBack(true));
      back();
      await act(async () => jest.advanceTimersByTime(150));
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
  it("at the first page, with nothing to close, back leaves the screen (router back, else exit the app)", async () => {
    const exit = jest.spyOn(BackHandler, "exitApp").mockImplementation(() => true as never);
    await mount();
    await act(async () => mockView.onCanGoBack(false));
    mockCanRouterBack = true;
    back();
    await act(async () => mockView.onBackReply({ id: idOf(), handled: false }));
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    mockCanRouterBack = false;
    back();
    await act(async () => mockView.onBackReply({ id: idOf(), handled: false }));
    expect(exit).toHaveBeenCalledTimes(1);
    expect(mockGoBack).not.toHaveBeenCalled();
  });
  it("the web's own sign-out (/bienvenida after a real page) runs the native logout", async () => {
    await mount();
    await act(async () => mockView.onNavigate("https://kizuna.example/"));
    await act(async () => mockView.onSignedOut());
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
  it("a kizuna://app link inside the web loads that path in the same WebView", async () => {
    await mount();
    mockView.onNative("/?path=%2Fretos&n=1");
    expect(mockReplace).toHaveBeenCalledWith("/?path=%2Fretos&n=1");
  });
  it("an invalid native session goes to the native login", async () => {
    mockHandoff = { ok: false, reason: "unauthorized" };
    await mount();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });
  it("offline with a prior web session opens the tab that was asked for", async () => {
    markWebLinked("u1");
    clearWebLinkedMemory(); // cold start: memory empty, disk still has this user
    mockConnected = false;
    mockHandoff = { ok: false, reason: "offline" };
    await mount("/retos");
    expect(mockView.state).toEqual({ kind: "ready", url: "https://kizuna.example/retos", offline: true });
    expect(mockView.deviceOffline).toBe(true);
    expect(mockReplace).not.toHaveBeenCalledWith("/login");
  });
  it("offline with a live web session still opens the saved tab, without asking the network", async () => {
    markWebLinked("u1");
    mockConnected = false;
    await mount("/perfil");
    expect(mockView.state).toEqual({ kind: "ready", url: "https://kizuna.example/perfil", offline: true });
    expect(mockView.deviceOffline).toBe(true);
  });
  it("offline cold start still opens the requested tab, not the last one visited", async () => {
    markWebLinked("u1");
    rememberLastShellUrl("https://kizuna.example/mapa", "https://kizuna.example");
    clearWebLinkedMemory();
    mockConnected = false;
    mockHandoff = { ok: false, reason: "offline" };
    await mount("/perfil");
    expect(mockView.state).toEqual({ kind: "ready", url: "https://kizuna.example/perfil", offline: true });
  });
  it("tapping Hoy from another tab while offline returns to native Hoy", async () => {
    markWebLinked("u1");
    mockConnected = false;
    await mount("/resumen");
    await act(async () => mockView.onNavigate("https://kizuna.example/"));
    await act(async () => undefined);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
  it("tapping Hoy from another tab while online stays in the web", async () => {
    markWebLinked("u1");
    await mount("/resumen");
    await act(async () => mockView.onNavigate("https://kizuna.example/"));
    await act(async () => undefined);
    expect(mockReplace).not.toHaveBeenCalledWith("/");
  });
  it("onNavigate persists a clean shell path and ignores handoff/login", async () => {
    await mount();
    await act(async () => mockView.onNavigate("https://kizuna.example/perfil/ajustes?x=1"));
    expect(lastShellPath()).toBe("/perfil/ajustes");
    await act(async () => mockView.onNavigate("https://kizuna.example/auth/native-handoff?token_hash=a&next=%2F"));
    expect(lastShellPath()).toBe("/perfil/ajustes");
    await act(async () => mockView.onNavigate("https://kizuna.example/login"));
    expect(lastShellPath()).toBe("/perfil/ajustes");
  });
  it("offline without a prior web session on this phone shows Sin conexión", async () => {
    mockConnected = false;
    mockHandoff = { ok: false, reason: "offline" };
    await mount();
    expect(mockView.state).toEqual({ kind: "offline" });
  });
});
