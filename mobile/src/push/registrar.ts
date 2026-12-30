import type * as Notifications from "expo-notifications";

type NotificationsApi = Pick<
  typeof Notifications,
  "getPermissionsAsync" | "requestPermissionsAsync" | "getExpoPushTokenAsync" | "setNotificationChannelAsync" | "addPushTokenListener"
>;

/** ask = the prompt can still be shown; blocked = denied and the system will not ask again (Settings only). */
export type PermissionState = "granted" | "ask" | "blocked";

export type PushRegistrarDeps = {
  notifications: NotificationsApi;
  api: { register(token: string): Promise<boolean>; unregister(token: string): Promise<boolean> };
  store: { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };
  projectId: string;
  /** Where a failed token fetch or registration goes (client_errors): a swallowed failure here is a user with no push. */
  report?: (stage: "token" | "register", error: unknown) => void;
};

const CHANNEL = "default";
const TOKEN_KEY = "token";
const ASKED_KEY = "asked";
const HIGH = 4; // Notifications.AndroidImportance.HIGH

/**
 * Push on the device: the default channel, the permission (the system prompt once after login, then the banner's tap, never
 * again once the system says it cannot ask), and the Expo token registered on the server and re-registered when the device token rotates.
 * Every call is best effort: no network or no Firebase config must never break the app.
 */
export type SyncOptions = { userId?: string; foreground?: boolean };

export function createPushRegistrar({ notifications, api, store, projectId, report: rawReport = () => undefined }: PushRegistrarDeps) {
  /**
   * `user|token` the server accepted in this run. A later sync for the same pair is skipped: posting again burns the
   * per-user rate limit, and fetching the Expo token on every foreground is what FCM answers with TOO_MANY_REGISTRATIONS.
   * Another account on this device changes the user half of the key, so that sync still posts.
   */
  let registered: string | null = null;
  /** The user of the last sync: a token rotation registers for them. */
  let currentUser = "";
  /** The prompt is up: a foreground sync (the dialog itself can fire one) waits for enable() to register. */
  let enabling = false;
  /** The device token of the last rotation. Reading the Expo token fires the listener again with the same one: without this, a server that refuses the registration is asked in a loop. */
  let deviceToken: string | null = null;

  const report = (stage: "token" | "register", error: unknown) => {
    try {
      rawReport(stage, error);
    } catch {
      // the reporter must never break registration
    }
  };

  async function ensureChannel(): Promise<void> {
    try {
      await notifications.setNotificationChannelAsync(CHANNEL, { name: "Kizuna", importance: HIGH });
    } catch {
      // not Android, or already there
    }
  }

  async function permission(): Promise<PermissionState> {
    const p = await notifications.getPermissionsAsync();
    return p.granted ? "granted" : p.canAskAgain ? "ask" : "blocked";
  }

  const tokenErrorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
  /** FCM refuses another device registration for a while; retrying makes it worse. */
  const tooManyRegistrations = (e: unknown) => /TOO_MANY_REGISTRATIONS/i.test(tokenErrorText(e));

  async function expoToken(): Promise<string> {
    let last: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { data } = await notifications.getExpoPushTokenAsync({ projectId });
        return data;
      } catch (e) {
        last = e;
        if (tooManyRegistrations(e)) break;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    throw last;
  }

  async function registerCurrent(foreground = false): Promise<void> {
    if (foreground && registered?.startsWith(`${currentUser}|`)) return;
    let data: string;
    try {
      data = await expoToken();
    } catch (e) {
      const stored = store.get(TOKEN_KEY);
      if (stored && tooManyRegistrations(e)) {
        data = stored; // keep the last token we already registered
      } else {
        report("token", e); // no token right now (no network, or no Firebase config in the build): the next sync retries
        return;
      }
    }
    const key = `${currentUser}|${data}`;
    if (key === registered) return;
    try {
      if (await api.register(data)) {
        registered = key;
        store.set(TOKEN_KEY, data);
      } else {
        report("register", new Error("push-token request failed"));
      }
    } catch (e) {
      report("register", e);
    }
  }

  async function enable(): Promise<PermissionState> {
    enabling = true;
    try {
      await ensureChannel(); // Android 13 needs the channel to exist before the prompt
      let state = await permission();
      if (state === "ask") {
        const asked = await notifications.requestPermissionsAsync();
        state = asked.granted ? "granted" : asked.canAskAgain ? "ask" : "blocked";
      }
      if (state === "granted") await registerCurrent();
      return state;
    } finally {
      enabling = false;
    }
  }

  return {
    ensureChannel,
    permission,
    /** The in-context prompt. Registers the token when granted. */
    enable,
    /**
     * The system prompt once per install, after login: Android 13+ starts without the permission, and a banner alone left
     * almost every user without a device token. Marked before asking, so a crash or a "no" never turns into a loop.
     */
    async askOnce(): Promise<PermissionState> {
      const state = await permission();
      if (state !== "ask" || store.get(ASKED_KEY)) return state;
      store.set(ASKED_KEY, "1");
      return enable();
    },
    /** After login / on open / back in the foreground: when already granted, (re)register this device. Never prompts. */
    async sync({ userId, foreground = false }: SyncOptions = {}): Promise<void> {
      if (userId !== undefined) currentUser = userId;
      if (foreground && enabling) return;
      await ensureChannel();
      try {
        if ((await permission()) === "granted") await registerCurrent(foreground);
      } catch {
        // permission read failed: nothing to register
      }
    },
    /** A rotated device token yields a new Expo token: register it (the server replaces the old row). */
    watchRotation(): () => void {
      const sub = notifications.addPushTokenListener((token) => {
        const next = JSON.stringify(token?.data ?? null);
        if (next === deviceToken) return;
        deviceToken = next;
        void registerCurrent();
      });
      return () => sub.remove();
    },
    /** Logout, best effort: delete this device's token from the server (needs the session still valid) and forget it. */
    async unregister(): Promise<void> {
      registered = null;
      const token = store.get(TOKEN_KEY);
      if (!token) return;
      await api.unregister(token);
      store.remove(TOKEN_KEY);
    },
  };
}
