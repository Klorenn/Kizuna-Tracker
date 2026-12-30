import { createPushRegistrar } from "./registrar";

const TOKEN_A = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]";
const TOKEN_B = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]";

function make(over: { perm?: { granted: boolean; canAskAgain: boolean }; afterAsk?: { granted: boolean; canAskAgain: boolean }; token?: string; register?: boolean; stored?: Record<string, string> } = {}) {
  let perm = over.perm ?? { granted: false, canAskAgain: true };
  let token = over.token ?? TOKEN_A;
  const mem = new Map<string, string>(Object.entries(over.stored ?? {}));
  const listeners: Array<() => void> = [];
  const notifications = {
    getPermissionsAsync: jest.fn(async () => perm),
    requestPermissionsAsync: jest.fn(async () => (perm = over.afterAsk ?? { granted: true, canAskAgain: true })),
    getExpoPushTokenAsync: jest.fn(async () => ({ data: token })),
    setNotificationChannelAsync: jest.fn(async () => null),
    addPushTokenListener: jest.fn((l: () => void) => { listeners.push(l); return { remove: jest.fn() }; }),
  };
  const api = { register: jest.fn(async (_t: string) => over.register ?? true), unregister: jest.fn(async (_t: string) => true) };
  const store = { get: (k: string) => mem.get(k) ?? null, set: (k: string, v: string) => void mem.set(k, v), remove: (k: string) => void mem.delete(k) };
  const report = jest.fn();
  const reg = createPushRegistrar({ notifications: notifications as never, api, store, projectId: "proj-1", report });
  return { reg, notifications, api, mem, report, rotate: (t: string) => { token = t; listeners.forEach((l) => (l as (t: { data: string }) => void)({ data: t })); } };
}

describe("push registrar", () => {
  it("creates the default high-importance channel", async () => {
    const m = make();
    await m.reg.ensureChannel();
    expect(m.notifications.setNotificationChannelAsync).toHaveBeenCalledWith("default", expect.objectContaining({ name: "Kizuna", importance: 4 }));
  });
  it("reads the permission without prompting: granted, ask, blocked", async () => {
    expect(await make({ perm: { granted: true, canAskAgain: true } }).reg.permission()).toBe("granted");
    expect(await make({ perm: { granted: false, canAskAgain: true } }).reg.permission()).toBe("ask");
    const blocked = make({ perm: { granted: false, canAskAgain: false } });
    expect(await blocked.reg.permission()).toBe("blocked");
    expect(blocked.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
  it("enable asks once (channel first, Android 13), then registers the token", async () => {
    const m = make();
    expect(await m.reg.enable()).toBe("granted");
    expect(m.notifications.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(m.notifications.requestPermissionsAsync.mock.invocationCallOrder[0]);
    expect(m.notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: "proj-1" });
    expect(m.api.register).toHaveBeenCalledWith(TOKEN_A);
    expect(m.mem.get("token")).toBe(TOKEN_A);
  });
  it("enable never re-prompts once the system says it cannot ask again", async () => {
    const m = make({ perm: { granted: false, canAskAgain: false } });
    expect(await m.reg.enable()).toBe("blocked");
    expect(m.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(m.api.register).not.toHaveBeenCalled();
  });
  it("a denial at the prompt is reported and nothing is registered", async () => {
    const m = make({ afterAsk: { granted: false, canAskAgain: false } });
    expect(await m.reg.enable()).toBe("blocked");
    expect(m.api.register).not.toHaveBeenCalled();
  });
  it("sync registers only when already granted and never prompts", async () => {
    const asking = make();
    await asking.reg.sync();
    expect(asking.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(asking.api.register).not.toHaveBeenCalled();
    const granted = make({ perm: { granted: true, canAskAgain: true } });
    await granted.reg.sync();
    expect(granted.api.register).toHaveBeenCalledWith(TOKEN_A);
  });
  it("a failed registration is not remembered, so the next sync retries", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true }, register: false });
    await m.reg.sync();
    expect(m.mem.has("token")).toBe(false);
  });
  it("a rotated token is registered again (old row is replaced by the server)", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    const stop = m.reg.watchRotation();
    m.rotate(TOKEN_B);
    await new Promise((r) => setTimeout(r, 0));
    expect(m.api.register).toHaveBeenCalledWith(TOKEN_B);
    expect(m.mem.get("token")).toBe(TOKEN_B);
    stop();
  });
  it("a refused registration is not retried in a loop when reading the token fires the listener again", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true }, register: false });
    m.reg.watchRotation();
    m.notifications.getExpoPushTokenAsync.mockImplementation(async () => {
      if (m.api.register.mock.calls.length < 20) m.rotate(TOKEN_B);
      return { data: TOKEN_B };
    });
    m.rotate(TOKEN_B);
    await new Promise((r) => setTimeout(r, 20));
    expect(m.api.register).toHaveBeenCalledTimes(1);
  });
  it("unregister deletes the stored token and forgets it; with none stored it does nothing", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    await m.reg.unregister();
    expect(m.api.unregister).not.toHaveBeenCalled();
    await m.reg.sync();
    await m.reg.unregister();
    expect(m.api.unregister).toHaveBeenCalledWith(TOKEN_A);
    expect(m.mem.has("token")).toBe(false);
  });
  it("an Expo token failure (no network, no Firebase) never throws", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    m.notifications.getExpoPushTokenAsync.mockRejectedValue(new Error("FIS_AUTH_ERROR"));
    await expect(m.reg.sync()).resolves.toBeUndefined();
    expect(m.api.register).not.toHaveBeenCalled();
  });
  it("retries a transient Expo token failure and registers when the next try works", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    m.notifications.getExpoPushTokenAsync.mockRejectedValueOnce(new Error("fetch failed"));
    await m.reg.sync();
    expect(m.api.register).toHaveBeenCalledWith(TOKEN_A);
    expect(m.report).not.toHaveBeenCalled();
  });
  it("TOO_MANY_REGISTRATIONS reuses the stored token and does not retry the Expo fetch", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true }, stored: { token: TOKEN_A } });
    m.notifications.getExpoPushTokenAsync.mockRejectedValue(new Error("TOO_MANY_REGISTRATIONS"));
    await m.reg.sync();
    expect(m.notifications.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
    expect(m.api.register).toHaveBeenCalledWith(TOKEN_A);
    expect(m.report).not.toHaveBeenCalled();
  });
  it("TOO_MANY_REGISTRATIONS with no stored token is reported once", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    const err = new Error("TOO_MANY_REGISTRATIONS");
    m.notifications.getExpoPushTokenAsync.mockRejectedValue(err);
    await m.reg.sync();
    expect(m.notifications.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
    expect(m.api.register).not.toHaveBeenCalled();
    expect(m.report).toHaveBeenCalledWith("token", err);
  });
  it("an Expo token failure is reported (a missing Firebase config is otherwise invisible)", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    const err = new Error("Default FirebaseApp is not initialized");
    m.notifications.getExpoPushTokenAsync.mockRejectedValue(err);
    await m.reg.sync();
    expect(m.report).toHaveBeenCalledWith("token", err);
  });
  it("a refused registration on the server is reported", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true }, register: false });
    await m.reg.sync();
    expect(m.report).toHaveBeenCalledWith("register", expect.any(Error));
  });
  it("a foreground sync for the same user and token does not fetch Expo or call the server again", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    await m.reg.sync({ userId: "u-a" });
    await m.reg.sync({ userId: "u-a", foreground: true });
    expect(m.notifications.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
    expect(m.api.register).toHaveBeenCalledTimes(1);
  });
  it("a later mount/login sync for the same user and token does not post again", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    await m.reg.sync({ userId: "u-a" });
    await m.reg.sync({ userId: "u-a" });
    expect(m.api.register).toHaveBeenCalledTimes(1);
  });
  it("another user signing in without a logout re-registers the device (the row moves to B)", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    await m.reg.sync({ userId: "u-a" });
    await m.reg.sync({ userId: "u-b", foreground: true });
    expect(m.api.register).toHaveBeenCalledTimes(2);
  });
  it("a foreground sync while the prompt (enable) is in flight does nothing", async () => {
    const m = make();
    let answer: (v: { granted: boolean; canAskAgain: boolean }) => void = () => undefined;
    m.notifications.requestPermissionsAsync.mockImplementationOnce(() => new Promise((res) => (answer = res)) as never);
    const enabling = m.reg.enable();
    await new Promise((r) => setTimeout(r, 0));
    m.notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);
    await m.reg.sync({ userId: "u-a", foreground: true });
    expect(m.api.register).not.toHaveBeenCalled();
    answer({ granted: true, canAskAgain: true });
    await enabling;
    expect(m.api.register).toHaveBeenCalledTimes(1);
  });
  it("a throwing register call never rejects enable or the rotation listener; it is reported", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    const err = new Error("boom");
    m.api.register.mockRejectedValue(err);
    await expect(m.reg.enable()).resolves.toBe("granted");
    expect(m.report).toHaveBeenCalledWith("register", err);
  });
  it("a throwing reporter never breaks the registrar", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true }, register: false });
    m.report.mockImplementation(() => {
      throw new Error("report broke");
    });
    await expect(m.reg.sync()).resolves.toBeUndefined();
  });
  it("after unregister (logout) the next sync registers again (another account may sign in)", async () => {
    const m = make({ perm: { granted: true, canAskAgain: true } });
    await m.reg.sync();
    await m.reg.unregister();
    await m.reg.sync();
    expect(m.api.register).toHaveBeenCalledTimes(2);
  });
  describe("askOnce", () => {
    it("prompts the first time the permission can be asked, and registers when granted", async () => {
      const m = make();
      expect(await m.reg.askOnce()).toBe("granted");
      expect(m.notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
      expect(m.api.register).toHaveBeenCalledWith(TOKEN_A);
    });
    it("never prompts again after the first time, even if the user said no", async () => {
      const m = make({ afterAsk: { granted: false, canAskAgain: true } });
      expect(await m.reg.askOnce()).toBe("ask");
      expect(await m.reg.askOnce()).toBe("ask");
      expect(m.notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    });
    it("remembers it asked across launches (persisted)", async () => {
      const m = make({ stored: { asked: "1" } });
      expect(await m.reg.askOnce()).toBe("ask");
      expect(m.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    });
    it("does not prompt when already granted or blocked", async () => {
      const granted = make({ perm: { granted: true, canAskAgain: true } });
      expect(await granted.reg.askOnce()).toBe("granted");
      const blocked = make({ perm: { granted: false, canAskAgain: false } });
      expect(await blocked.reg.askOnce()).toBe("blocked");
      expect(granted.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
      expect(blocked.notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    });
  });
});
