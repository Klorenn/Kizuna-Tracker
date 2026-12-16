/**
 * The service worker caches immutable public assets, and shell HTML for BottomNav tabs plus
 * Perfil / Ajustes (and their read-only subpages) so those screens open without a connection
 * after a prior online visit. Plain check-ins still queue offline (offline-queue). Shell HTML is
 * NetworkFirst; the kept copy is only the fallback, and is dropped on sign-out (CLEAR_CACHES).
 * Everything else (other pages, RSC payloads, /api, Supabase and signed photo URLs) goes straight
 * to the network and is never stored on the device.
 */
export type CacheMatch = { url: URL; sameOrigin: boolean; request: Pick<Request, 'destination'> & Partial<Pick<Request, 'mode'>> }

export function isStaticAsset({ url, sameOrigin, request }: CacheMatch): boolean {
  if (!sameOrigin) return false
  const p = url.pathname
  return p.startsWith('/_next/static/') || p.startsWith('/icons/') || p.startsWith('/brand/') || p.startsWith('/avatars/') || p.startsWith('/backgrounds/') || request.destination === 'font'
}

/** Brand art (cat GIFs and stills): same-origin /brand/ files. Cached apart so it can be bounded. */
export function isBrandAsset({ url, sameOrigin }: CacheMatch): boolean {
  return sameOrigin && url.pathname.startsWith('/brand/')
}

/** Brand files change name with a ?v= query on every re-encode: old versions must age out. */
export const BRAND_CACHE_NAME = 'kizuna-brand'
export const BRAND_CACHE_LIMITS = { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30 } as const

/** Names of the runtime caches (not the precache) the page clears on sign-out. */
export const STATIC_CACHE_NAME = 'kizuna-static'

/**
 * Files the service worker downloads on install (Serwist precache). Serwist's default also takes
 * every file in public/, which pulled the 3 MB of cat GIFs onto the phone while the first screen
 * was still loading. Brand art is cached on first use instead (isStaticAsset above).
 */
export const PRECACHE_GLOBS = [
  '.next/static/**/*.{js,css,html,ico,apng,png,avif,jpg,jpeg,jfif,pjpeg,pjp,gif,svg,webp,json,webmanifest}',
  'public/icons/**/*',
  'public/avatars/**/*',
]

/**
 * Exact paths whose document navigations are kept for offline (empty search only).
 * BottomNav tabs + Perfil/Ajustes tree + legal pages from Ajustes (read-only shell; mutations still need network).
 */
export const SHELL_PATHS = [
  '/',
  '/amigos',
  '/retos',
  '/resumen',
  '/perfil',
  '/perfil/ajustes',
  '/perfil/ajustes/novedades',
  '/perfil/comentarios',
  '/legal/terminos',
  '/legal/privacidad',
] as const

/** Runtime cache for shell HTML; not "precache" in the name so sign-out deletes it. */
export const SHELL_CACHE_NAME = 'kizuna-shell'

/** Bound the shell cache to the known path list (visited pages only; eviction if exceeded). */
export const SHELL_CACHE_MAX_ENTRIES = SHELL_PATHS.length

/** How long to wait for the network before showing the kept copy (a weak signal must not hang the app). */
export const HOME_NETWORK_TIMEOUT_S = 4

/** BottomNav tab opened as a page (not an RSC or data request). */
export function isOfflineShell({ url, sameOrigin, request }: CacheMatch): boolean {
  return (
    sameOrigin &&
    request.mode === 'navigate' &&
    url.search === '' &&
    (SHELL_PATHS as readonly string[]).includes(url.pathname)
  )
}

/** @deprecated Prefer isOfflineShell; Hoy-only matcher kept for older tests and call sites. */
export function isOfflineHome(match: CacheMatch): boolean {
  return isOfflineShell(match) && match.url.pathname === '/'
}

/** @deprecated Prefer SHELL_CACHE_NAME. */
export const HOME_CACHE_NAME = SHELL_CACHE_NAME

/** Only a real document is kept: never a redirect to /login, an error page or a non-HTML answer. */
export function isCacheableShell(response: Pick<Response, 'status' | 'redirected' | 'headers'>): boolean {
  return response.status === 200 && !response.redirected && (response.headers.get('content-type') ?? '').includes('text/html')
}

/** @deprecated Prefer isCacheableShell. */
export const isCacheableHome = isCacheableShell
