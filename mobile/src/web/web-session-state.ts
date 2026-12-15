import { createMMKV } from "react-native-mmkv";

/** Whether the WebView already holds a web session for this user in this app run: one handoff is enough unless it lands on /login. */
let linkedUser: string | null = null;

/**
 * The same fact kept across restarts, only for the offline start: with no network there is no handoff, but the WebView
 * still has its cookies and the web's service worker still has Hoy, so the page can open as it was (see offlineUrl).
 */
const KEY = "linked-user";
type Store = { getString(key: string): string | undefined; set(key: string, value: string): void; remove(key: string): unknown };
let store: Store | null | undefined;
function disk(): Store | null {
  if (store === undefined) {
    try {
      store = createMMKV({ id: "web" }) as unknown as Store;
    } catch {
      store = null; // no storage: the offline start just shows "Sin conexión", as before
    }
  }
  return store;
}

export const markWebLinked = (userId: string) => {
  linkedUser = userId;
  try {
    disk()?.set(KEY, userId);
  } catch {}
};
export const isWebLinked = (userId: string) => linkedUser !== null && linkedUser === userId;
export const clearWebLinked = () => {
  linkedUser = null;
  try {
    disk()?.remove(KEY);
  } catch {}
};
/** Drops only the in-memory flag (as after a process restart); the disk value stays for offline start. */
export const clearWebLinkedMemory = () => {
  linkedUser = null;
};
/** True when this user had a web session in the WebView the last time the app could reach the server. */
export const wasWebLinked = (userId: string) => {
  try {
    return userId !== "" && disk()?.getString(KEY) === userId;
  } catch {
    return false;
  }
};
