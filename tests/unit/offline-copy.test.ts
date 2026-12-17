import { afterEach, describe, expect, it, vi } from "vitest";
import {
  OFFLINE_COPY,
  assertOnline,
  guardOnline,
  pendingPhotoCopy,
  pendingSyncCopy,
} from "@/lib/offline-copy";

describe("OFFLINE_COPY", () => {
  it("banner offline is ~1 line: browse what you opened; marks, steps, sums and pending photos are kept", () => {
    expect(OFFLINE_COPY.bannerOffline).toMatch(/sin conexión/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/puedes mirar/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/ya abierto/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/marcas/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/pasos/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/sumas/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/fotos pendientes/i);
    expect(OFFLINE_COPY.bannerOffline.length).toBeLessThan(120);
  });

  it("needsNetwork is a short tú line", () => {
    expect(OFFLINE_COPY.needsNetwork).toBe("Esto necesita internet.");
  });

  it("pendingSyncCopy is empty when nothing waits, and names the count otherwise", () => {
    expect(pendingSyncCopy(0)).toBe("");
    expect(pendingSyncCopy(1)).toBe("1 cambio se enviará al volver la señal.");
    expect(pendingSyncCopy(3)).toBe("3 cambios se enviarán al volver la señal.");
  });

  it("pendingPhotoCopy is empty when none, and asks to take the photo when signal returns", () => {
    expect(pendingPhotoCopy(0)).toBe("");
    expect(pendingPhotoCopy(1)).toBe("1 foto pendiente: tómala cuando vuelva la señal.");
    expect(pendingPhotoCopy(2)).toBe("2 fotos pendientes: tómalas cuando vuelva la señal.");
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
