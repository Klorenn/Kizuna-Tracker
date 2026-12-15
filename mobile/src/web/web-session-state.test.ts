import { clearWebLinked, clearWebLinkedMemory, isWebLinked, markWebLinked, wasWebLinked } from "./web-session-state";

jest.mock("react-native-mmkv", () => ({
  createMMKV: () => {
    const m = new Map<string, string>();
    return { getString: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => m.delete(k) };
  },
}));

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
});
