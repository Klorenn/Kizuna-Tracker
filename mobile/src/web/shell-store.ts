import { createMMKV } from "react-native-mmkv";
import { isKizunaDocument, shellPathOf } from "./shell-document";
import { isShellPathname } from "./shell-pathname";

/**
 * The shell HTML kept on the phone (MMKV `shell-docs`). Cleared with the web session on logout.
 * Separate from the WebView module so opening a page does not load the store.
 */

const PREFIX = "doc:";
const INDEX = "index";

type Store = { getString(key: string): string | undefined; set(key: string, value: string): void; remove(key: string): unknown };
let store: Store | null | undefined;
function disk(): Store | null {
  if (store === undefined) {
    try {
      store = createMMKV({ id: "shell-docs" }) as unknown as Store;
    } catch {
      store = null;
    }
  }
  return store;
}

function readIndex(d: Store): string[] {
  try {
    const raw = d.getString(INDEX);
    if (!raw) return [];
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((p): p is string => typeof p === "string" && isShellPathname(p)) : [];
  } catch {
    return [];
  }
}

const docKey = (pathname: string) => `${PREFIX}${encodeURIComponent(pathname)}`;

/** Keeps the latest HTML for that shell path. No-op when it is not our shell or not a Kizuna document. */
export function saveShellDocument(url: string, origin: string, html: string): void {
  const path = shellPathOf(url, origin);
  if (!path || !isKizunaDocument(html)) return;
  const d = disk();
  if (!d) return;
  try {
    d.set(docKey(path), html);
    const index = readIndex(d).filter((p) => p !== path);
    index.push(path);
    d.set(INDEX, JSON.stringify(index));
  } catch {
    // a full disk must not take the page down; the next paint tries again
  }
}

/** The saved document for that shell URL, or null. */
export function readShellDocument(url: string, origin: string): string | null {
  const path = shellPathOf(url, origin);
  if (!path) return null;
  try {
    const html = disk()?.getString(docKey(path));
    return html && isKizunaDocument(html) ? html : null;
  } catch {
    return null;
  }
}

/** Drops every saved shell document (logout, stale cookies). */
export function clearShellDocuments(): void {
  try {
    const d = disk();
    if (!d) return;
    for (const p of readIndex(d)) d.remove(docKey(p));
    d.remove(INDEX);
  } catch {
    // logout still finishes; the next save overwrites the same keys
  }
}
