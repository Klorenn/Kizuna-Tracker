import {
  clearWebLinked,
  clearWebLinkedMemory,
  isWebLinked,
  lastShellPath,
  markWebLinked,
  offlineStartUrl,
  rememberLastShellUrl,
  wasWebLinked,
} from "./web-session-state";

jest.mock("react-native-mmkv", () => ({
  createMMKV: () => {
    const m = new Map<string, string>();
    return { getString: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => m.delete(k) };
  },
}));

const O = "https://kizuna.example";

describe("web session state", () => {
  afterEach(clearWebLinked);
  it("remembers that the WebView holds a session for that user only", () => {
    expect(isWebLinked("u1")).toBe(false);
    markWebLinked("u1");
    expect(isWebLinked("u1")).toBe(true);
    expect(isWebLinked("u2")).toBe(false);
  });
  it("is also kept for the next run, for that user only, until cleared", () => {
    expect(wasWebLinked("u1")).toBe(false);
    markWebLinked("u1");
    expect(wasWebLinked("u1")).toBe(true);
    expect(wasWebLinked("u2")).toBe(false);
    expect(wasWebLinked("")).toBe(false);
    clearWebLinked();
    expect(wasWebLinked("u1")).toBe(false);
  });
  it("is forgotten on clear (logout, stale cookies)", () => {
    markWebLinked("u1");
    clearWebLinked();
    expect(isWebLinked("u1")).toBe(false);
  });
  it("a process restart forgets memory but keeps the disk value for offline", () => {
    markWebLinked("u1");
    clearWebLinkedMemory();
    expect(isWebLinked("u1")).toBe(false);
    expect(wasWebLinked("u1")).toBe(true);
  });

  describe("last shell path for offline cold start", () => {
    it("defaults to Hoy when nothing was remembered", () => {
      expect(lastShellPath()).toBe("/");
      markWebLinked("u1");
      expect(offlineStartUrl(O, "u1")).toBe(`${O}/`);
    });
    it("persists a clean shell pathname from a same-origin visit", () => {
      rememberLastShellUrl(`${O}/mapa`, O);
      expect(lastShellPath()).toBe("/mapa");
      rememberLastShellUrl(`${O}/retos/abc-123`, O);
      expect(lastShellPath()).toBe("/retos/abc-123");
    });
    it("strips query/hash and still keeps the shell pathname", () => {
      rememberLastShellUrl(`${O}/amigos?tab=1#x`, O);
      expect(lastShellPath()).toBe("/amigos");
    });
    it("ignores handoff, login, bienvenida, and non-shell paths", () => {
      rememberLastShellUrl(`${O}/mapa`, O);
      rememberLastShellUrl(`${O}/auth/native-handoff?token_hash=a&next=%2F`, O);
      expect(lastShellPath()).toBe("/mapa");
      rememberLastShellUrl(`${O}/login`, O);
      expect(lastShellPath()).toBe("/mapa");
      rememberLastShellUrl(`${O}/bienvenida`, O);
      expect(lastShellPath()).toBe("/mapa");
      rememberLastShellUrl(`${O}/admin`, O);
      expect(lastShellPath()).toBe("/mapa");
    });
    it("ignores other origins", () => {
      rememberLastShellUrl(`${O}/retos`, O);
      rememberLastShellUrl("https://evil.com/mapa", O);
      expect(lastShellPath()).toBe("/retos");
    });
    it("offline start uses the last shell path when this user was linked", () => {
      markWebLinked("u1");
      rememberLastShellUrl(`${O}/perfil/ajustes`, O);
      expect(offlineStartUrl(O, "u1")).toBe(`${O}/perfil/ajustes`);
      expect(offlineStartUrl(O, "u2")).toBeNull();
    });
    it("clear drops the last shell path too", () => {
      markWebLinked("u1");
      rememberLastShellUrl(`${O}/mapa`, O);
      clearWebLinked();
      expect(lastShellPath()).toBe("/");
    });
  });
});
