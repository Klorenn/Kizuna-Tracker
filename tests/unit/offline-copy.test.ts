import { afterEach, describe, expect, it, vi } from "vitest";
import { OFFLINE_COPY, assertOnline, guardOnline } from "@/lib/offline-copy";

describe("OFFLINE_COPY", () => {
  it("banner says you can browse screens already opened, and mutations may need the network", () => {
    expect(OFFLINE_COPY.bannerOffline).toMatch(/puedes mirar/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/ya abriste/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/hábitos simples/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/pasos/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/sumas/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/necesitar red|necesita red/i);
  });

  it("needsNetwork is a short tú line", () => {
    expect(OFFLINE_COPY.needsNetwork).toBe("Esto necesita internet.");
  });
});

describe("assertOnline / guardOnline", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("assertOnline returns true online and does not notify", () => {
    vi.stubGlobal("navigator", { onLine: true });
    const notify = vi.fn();
    expect(assertOnline(notify)).toBe(true);
    expect(notify).not.toHaveBeenCalled();
  });

  it("assertOnline notifies needsNetwork and returns false offline", () => {
    vi.stubGlobal("navigator", { onLine: false });
    const notify = vi.fn();
    expect(assertOnline(notify)).toBe(false);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(OFFLINE_COPY.needsNetwork);
  });

  it("guardOnline skips the action offline", () => {
    vi.stubGlobal("navigator", { onLine: false });
    const notify = vi.fn();
    const action = vi.fn();
    expect(guardOnline(notify, action)).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(OFFLINE_COPY.needsNetwork);
  });

  it("guardOnline runs the action online", () => {
    vi.stubGlobal("navigator", { onLine: true });
    const notify = vi.fn();
    const action = vi.fn();
    expect(guardOnline(notify, action)).toBe(true);
    expect(action).toHaveBeenCalledOnce();
    expect(notify).not.toHaveBeenCalled();
  });
});
