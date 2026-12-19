import { isShellPathname } from "./shell-pathname";

/**
 * Native copy of a shell page. Android WebView reports a main-frame network error
 * (and shows its own error page) before the service worker can answer, so the offline
 * open loads this HTML with the real URL as baseUrl instead of asking the network.
 */

export const SHELL_TYPE = "kizuna.shell";
export const SHELL_CHUNK_CHARS = 80_000;
export const SHELL_MAX_CHARS = 1_200_000;
export const SHELL_MAX_CHUNKS = 16;

/** Same-origin https shell pathname, or null. Query and hash are dropped. */
export function shellPathOf(url: string, origin: string): string | null {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url.trim());
  if (!m || m[1].toLowerCase() !== "https") return null;
  if (m[2].includes("@")) return null;
  const originHost = /^https:\/\/([^/?#]+)/i.exec(origin.trim())?.[1]?.toLowerCase();
  if (!originHost || m[2].toLowerCase() !== originHost) return null;
  const path = m[3] || "/";
  const pathname = path.startsWith("/") ? path : `/${path}`;
  return isShellPathname(pathname) ? pathname : null;
}

/** A real Kizuna document, not the WebView's network error page. */
export function isKizunaDocument(html: string): boolean {
  return html.length > 0 && html.length <= SHELL_MAX_CHARS && html.includes("<html") && html.includes("data-theme=") && !html.includes("net::ERR_");
}

export type ShellChunk = { url: string; index: number; total: number; chunk: string };

/**
 * One piece of a shell document posted by the page. Exact shape `{ t, i, n, u, c }`,
 * from our origin, and only for a shell path. Anything else is dropped.
 */
export function parseShellChunk(data: unknown, pageUrl: unknown, origin: string): ShellChunk | null {
  if (typeof data !== "string" || data.length > SHELL_CHUNK_CHARS + 2048 || typeof pageUrl !== "string") return null;
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 5 || !keys.every((k) => k === "t" || k === "i" || k === "n" || k === "u" || k === "c")) return null;
  if (o.t !== SHELL_TYPE || typeof o.i !== "number" || typeof o.n !== "number" || typeof o.u !== "string" || typeof o.c !== "string") return null;
  if (!Number.isSafeInteger(o.i) || !Number.isSafeInteger(o.n) || o.n < 1 || o.n > SHELL_MAX_CHUNKS || o.i < 0 || o.i >= o.n) return null;
  if (o.c.length > SHELL_CHUNK_CHARS) return null;
  const page = shellPathOf(pageUrl, origin);
  const posted = shellPathOf(o.u, origin);
  // the open page, or another shell tab warmed from it (Perfil while sitting on Hoy)
  if (!page || !posted) return null;
  return { url: `${origin}${posted}`, index: o.i, total: o.n, chunk: o.c };
}

/** Joins chunks of one document. A new url or total starts over. Returns HTML only when every piece is present and it is a Kizuna document. */
export function createShellAssembler(): (chunk: ShellChunk) => string | null {
  let acc: { url: string; total: number; parts: Array<string | undefined> } | null = null;
  return (chunk) => {
    if (!acc || acc.url !== chunk.url || acc.total !== chunk.total) acc = { url: chunk.url, total: chunk.total, parts: Array.from({ length: chunk.total }) };
    acc.parts[chunk.index] = chunk.chunk;
    if (acc.parts.some((p) => p === undefined)) return null;
    const html = acc.parts.join("");
    acc = null;
    return isKizunaDocument(html) ? html : null;
  };
}

/**
 * Runs in the page after a confirmed paint. Posts the shell HTML in chunks (the bridge
 * cannot take the whole document at once). Prefers the service-worker copy (the raw
 * response); falls back to the live document. Ends with `true` so the WebView evaluates it.
 */
export const SHELL_CAPTURE_JS = `(function(){try{if(location.protocol!=="https:"||!window.ReactNativeWebView)return;var send=function(html,href){if(!html||html.indexOf("data-theme=")<0||html.indexOf("net::ERR_")>=0||html.length>${SHELL_MAX_CHARS})return;var n=Math.ceil(html.length/${SHELL_CHUNK_CHARS});if(n<1||n>${SHELL_MAX_CHUNKS})return;for(var i=0;i<n;i++){window.ReactNativeWebView.postMessage(JSON.stringify({t:${JSON.stringify(SHELL_TYPE)},i:i,n:n,u:href||location.href,c:html.slice(i*${SHELL_CHUNK_CHARS},(i+1)*${SHELL_CHUNK_CHARS})}));}};var fromDom=function(){var root=document.documentElement;if(root)send("<!DOCTYPE html>"+root.outerHTML,location.href);};if(typeof caches==="undefined"||!caches.match){fromDom();return;}caches.match(location.href).then(function(res){if(!res||!res.ok){fromDom();return;}return res.text().then(function(t){if(t&&t.indexOf("data-theme=")>=0)send(t,location.href);else fromDom();});}).catch(fromDom);}catch(e){}})();true;`;

/** Tabs warmed after a paint so Perfil, Retos and Resumen exist on disk before the signal drops. */
export const SHELL_TAB_PATHS = ["/", "/amigos", "/retos", "/resumen", "/perfil"] as const;

export const SHELL_WARM_JS = `(function(){try{if(location.protocol!=="https:"||!window.ReactNativeWebView||navigator.onLine===false)return;var paths=${JSON.stringify([...SHELL_TAB_PATHS])};var send=function(html,href){if(!html||html.indexOf("data-theme=")<0||html.indexOf("net::ERR_")>=0||html.length>${SHELL_MAX_CHARS})return;var n=Math.ceil(html.length/${SHELL_CHUNK_CHARS});if(n<1||n>${SHELL_MAX_CHUNKS})return;for(var i=0;i<n;i++){window.ReactNativeWebView.postMessage(JSON.stringify({t:${JSON.stringify(SHELL_TYPE)},i:i,n:n,u:href,c:html.slice(i*${SHELL_CHUNK_CHARS},(i+1)*${SHELL_CHUNK_CHARS})}));}};var next=function(i){if(i>=paths.length)return;var path=paths[i];if(path===location.pathname){next(i+1);return;}fetch(path,{credentials:"include",headers:{Accept:"text/html"}}).then(function(res){if(!res.ok)return "";return res.text();}).then(function(html){if(html)send(html,location.origin+path);}).catch(function(){}).then(function(){next(i+1);});};next(0);}catch(e){}})();true;`;
