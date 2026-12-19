/**
 * The service worker caches immutable public assets, and shell HTML for authenticated app
 * screens so those routes open without a connection after a prior online visit. Plain check-ins
 * still queue offline (offline-queue). Shell HTML is NetworkFirst; the kept copy is only the
 * fallback, and is dropped on sign-out (CLEAR_CACHES). Everything else (RSC payloads, /api,
 * Supabase and signed photo URLs) goes straight to the network and is never stored on the device.
 */
export type CacheMatch = {
  url: URL
  sameOrigin: boolean
  request: Pick<Request, 'destination'> & Partial<Pick<Request, 'mode' | 'headers'>>
}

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
 * Authenticated app screens + legal from Ajustes. Auth login/registro and admin are excluded.
 */
export const SHELL_PATHS = [
  '/',
  '/amigos',
  '/amigos/explorar',
  '/retos',
  '/retos/nuevo',
  '/retos/practica',
  '/resumen',
  '/resumen/peso',
  '/resumen/lectura',
  '/resumen/tiempo',
  '/resumen/series',
  '/resumen/distancia',
  '/resumen/gimnasio',
  '/perfil',
  '/perfil/ajustes',
  '/perfil/ajustes/novedades',
  '/perfil/comentarios',
  '/habitos/nuevo',
  '/habitos/archivados',
  '/habitos/rutinas',
  '/notificaciones',
  '/metas',
  '/mapa',
  '/deudas',
  '/libros',
  '/series',
  '/grupos',
  '/grupos/nuevo',
  '/grupos/explorar',
  '/listo',
  '/legal/terminos',
  '/legal/privacidad',
] as const

/**
 * Dynamic authenticated routes: once visited online, that exact URL can open offline.
 * Reserved static segments (nuevo, archivados, …) also match exact SHELL_PATHS — either is fine.
 */
export const SHELL_PATH_PATTERNS: readonly RegExp[] = [
  /^\/habitos\/[^/]+$/,
  /^\/habitos\/[^/]+\/(editar|entrenamiento|pomodoro|visto|tiempo|lectura|foto|distancia)$/,
  /^\/retos\/[^/]+$/,
  /^\/grupos\/[^/]+$/,
  /^\/grupos\/[^/]+\/vista$/,
  /^\/mapa\/viajes\/[^/]+$/,
  /^\/resumen\/ejercicio\/[^/]+$/,
  /^\/resumen\/cantidad\/[^/]+$/,
  /^\/resumen\/gimnasio\/[^/]+$/,
  /^\/@[^/]+$/,
  /^\/u\/[^/]+$/,
]

/** Extra cache slots for visited dynamic shells (/habitos/:id, /retos/:id, …). */
export const SHELL_DYNAMIC_CACHE_BUDGET = 48

/** Runtime cache for shell HTML; not "precache" in the name so sign-out deletes it. */
export const SHELL_CACHE_NAME = 'kizuna-shell'

/** Bound the shell cache to known static paths plus room for visited dynamic URLs. */
export const SHELL_CACHE_MAX_ENTRIES = SHELL_PATHS.length + SHELL_DYNAMIC_CACHE_BUDGET

/** How long to wait for the network before showing the kept copy (a weak signal must not hang the app). */
export const HOME_NETWORK_TIMEOUT_S = 4

/** True when pathname is an exact shell path or a known dynamic shell pattern. */
export function isShellPathname(pathname: string): boolean {
  if ((SHELL_PATHS as readonly string[]).includes(pathname)) return true
  return SHELL_PATH_PATTERNS.some((re) => re.test(pathname))
}

function header(request: CacheMatch['request'], name: string): string | null {
  try {
    return request.headers?.get(name) ?? null
  } catch {
    return null
  }
}

/**
 * Authenticated shell HTML: a document navigation, or a same-origin warmup fetch that asks for HTML.
 * RSC / prefetch flights stay on the network: they are not a page the person can open offline.
 */
export function isOfflineShell({ url, sameOrigin, request }: CacheMatch): boolean {
  if (!sameOrigin || url.search !== '' || !isShellPathname(url.pathname)) return false
  if (header(request, 'RSC') || header(request, 'Next-Router-Prefetch') || header(request, 'Next-Router-State-Tree')) return false
  if (request.mode === 'navigate') return true
  return (header(request, 'Accept') ?? '').includes('text/html')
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
