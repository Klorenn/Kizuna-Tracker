/**
 * The service worker caches immutable public assets, and ONE authenticated page: Hoy ("/"), so the
 * app opens without a connection and plain check-ins can be made (offline-queue). Hoy is served
 * from the network whenever there is one; its copy is only the fallback, holds one entry, and is
 * dropped on sign-out (CLEAR_CACHES). Everything else (other pages, RSC payloads, /api, Supabase and
 * signed photo URLs) goes straight to the network and is never stored on the device.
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

/** Hoy opened as a page (not an RSC or data request): the one authenticated response kept for offline. */
export function isOfflineHome({ url, sameOrigin, request }: CacheMatch): boolean {
  return sameOrigin && request.mode === 'navigate' && url.pathname === '/' && url.search === ''
}
/** Not "precache" in the name: sign-out deletes every cache that is not the precache. */
export const HOME_CACHE_NAME = 'kizuna-home'
/** How long to wait for the network before showing the kept copy (a weak signal must not hang the app). */
export const HOME_NETWORK_TIMEOUT_S = 4
/** Only a real Hoy is kept: never a redirect to /login, an error page or a non-HTML answer. */
export function isCacheableHome(response: Pick<Response, 'status' | 'redirected' | 'headers'>): boolean {
  return response.status === 200 && !response.redirected && (response.headers.get('content-type') ?? '').includes('text/html')
}
