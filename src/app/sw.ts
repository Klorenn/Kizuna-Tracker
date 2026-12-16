/// <reference lib="webworker" />
import { CacheFirst, ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from 'serwist'
import {
  BRAND_CACHE_LIMITS,
  BRAND_CACHE_NAME,
  HOME_NETWORK_TIMEOUT_S,
  isBrandAsset,
  isCacheableShell,
  isOfflineShell,
  isStaticAsset,
  SHELL_CACHE_MAX_ENTRIES,
  SHELL_CACHE_NAME,
  STATIC_CACHE_NAME,
} from '../lib/sw-cache'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}
declare const self: ServiceWorkerGlobalScope

new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // brand art: its own bounded cache (entries and age), so superseded versions are evicted
    {
      matcher: isBrandAsset,
      handler: new CacheFirst({
        cacheName: BRAND_CACHE_NAME,
        matchOptions: { ignoreSearch: false },
        plugins: [new ExpirationPlugin({ ...BRAND_CACHE_LIMITS, purgeOnQuotaError: true })],
      }),
    },
    // the query is part of the cache key: /brand/x.gif?v=2 is a different entry from ?v=1
    { matcher: isStaticAsset, handler: new CacheFirst({ cacheName: STATIC_CACHE_NAME, matchOptions: { ignoreSearch: false } }) },
    // Shell tabs + Perfil/Ajustes: network when there is one, else the copy from the last visit
    {
      matcher: isOfflineShell,
      handler: new NetworkFirst({
        cacheName: SHELL_CACHE_NAME,
        networkTimeoutSeconds: HOME_NETWORK_TIMEOUT_S,
        plugins: [
          { cacheWillUpdate: async ({ response }) => (isCacheableShell(response) ? response : null) },
          new ExpirationPlugin({ maxEntries: SHELL_CACHE_MAX_ENTRIES, purgeOnQuotaError: true }),
        ],
      }),
    },
    // every other page, RSC, /api, Supabase: never cached
    { matcher: () => true, handler: new NetworkOnly() },
  ],
}).addEventListeners()

// Sign-out: drop every runtime cache (the precache is public app shell and stays).
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type !== 'CLEAR_CACHES') return
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((n) => !n.includes('precache')).map((n) => caches.delete(n)))),
  )
})

self.addEventListener('push', (event) => {
  let data: { title?: string; body?: string; url?: string } = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    // ignore malformed payloads, show the generic notification
  }
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Kizuna', {
      body: data.body ?? '',
      icon: '/icons/icon-192.png',
      badge: '/icons/favicon-32.png',
      data: { url: data.url ?? '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data as { url?: string } | undefined)?.url ?? '/', self.location.origin)
  const url = (target.origin === self.location.origin ? target : new URL('/', self.location.origin)).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus()
          if ('navigate' in w) await w.navigate(url)
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})

// Brand art moved to its own bounded cache: drop the copies the older shared static cache holds.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then(async (cache) => {
      for (const req of await cache.keys()) {
        if (new URL(req.url).pathname.startsWith('/brand/')) await cache.delete(req)
      }
    }),
  )
})
