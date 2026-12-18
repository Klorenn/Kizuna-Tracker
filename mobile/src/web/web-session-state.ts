import { createMMKV } from "react-native-mmkv";
import { clearShellDocuments } from "./shell-store";
import { isShellPathname } from "./shell-pathname";

/** Whether the WebView already holds a web session for this user in this app run: one handoff is enough unless it lands on /login. */
let linkedUser: string | null = null;

/**
 * The same fact kept across restarts, only for the offline start: with no network there is no handoff, but the WebView
 * still has its cookies and the web's service worker still has shell HTML, so the page can open as it was (see offlineStartUrl).
 */
const LINKED_KEY = "linked-user";
/** Last same-origin shell pathname visited in the WebView (clean path, no query). Used on offline cold start. */
const LAST_SHELL_KEY = "last-shell-path";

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

/** Same-origin https pathname without query/hash (RN URL getters are incomplete; keep parsing local). */
function sameOriginPathname(url: string, origin: string): string | null {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url.trim());
  if (!m || m[1].toLowerCase() !== "https") return null;
  const authority = m[2];
  if (authority.includes("@")) return null; // never persist credentialed URLs
  const host = authority.toLowerCase();
  const originHost = /^https:\/\/([^/?#]+)/i.exec(origin.trim())?.[1]?.toLowerCase();
  if (!originHost || host !== originHost) return null;
  const path = m[3] || "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export const markWebLinked = (userId: string) => {
  linkedUser = userId;
  try {
    disk()?.set(LINKED_KEY, userId);
  } catch {}
};
export const isWebLinked = (userId: string) => linkedUser !== null && linkedUser === userId;
export const clearWebLinked = () => {
  linkedUser = null;
  try {
    const d = disk();
    d?.remove(LINKED_KEY);
    d?.remove(LAST_SHELL_KEY);
    clearShellDocuments();
  } catch {}
};
/** Drops only the in-memory flag (as after a process restart); the disk value stays for offline start. */
export const clearWebLinkedMemory = () => {
  linkedUser = null;
};

/** True when this user had a web session in the WebView the last time the app could reach the server. */
export const wasWebLinked = (userId: string) => {
  try {
    return userId !== "" && disk()?.getString(LINKED_KEY) === userId;
  } catch {
    return false;
  }
};

/**
 * Remember a visited same-origin shell route as a clean pathname (no query).
 * Skips handoff, login, bienvenida, and anything outside the shell allowlist.
 */
export const rememberLastShellUrl = (url: string, origin: string) => {
  const pathname = sameOriginPathname(url, origin);
  if (!pathname || !isShellPathname(pathname)) return;
  try {
    disk()?.set(LAST_SHELL_KEY, pathname);
  } catch {}
};

/** Last persisted shell pathname, or `/` when missing / invalid. */
export const lastShellPath = (): string => {
  try {
    const p = disk()?.getString(LAST_SHELL_KEY);
    return p && isShellPathname(p) ? p : "/";
  } catch {
    return "/";
  }
};

/**
 * Offline cold-start URL when this phone already held a web session: last shell path if known, else Hoy (`/`).
 */
export const offlineStartUrl = (apiUrl: string, userId: string): string | null => {
  if (!wasWebLinked(userId)) return null;
  return `${apiUrl}${lastShellPath()}`;
};
