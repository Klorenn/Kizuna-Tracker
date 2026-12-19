import { isShellPathname } from '@/lib/sw-cache'

/** When offline, in-app Links must hard-navigate so the SW sees mode=navigate and can serve shell HTML. */
export function shouldHardNavigateOffline(online: boolean): boolean {
  return !online
}

/**
 * The browser online bit, unless the native WebView marked the phone offline.
 * Android WebView often leaves `navigator.onLine` true with no route to the internet.
 */
export function isShellOnline(online: boolean = typeof navigator === 'undefined' ? true : navigator.onLine): boolean {
  if (!online) return false
  try {
    return (globalThis as { __KIZUNA_OFFLINE__?: boolean }).__KIZUNA_OFFLINE__ !== true
  } catch {
    return true
  }
}

/**
 * Offline hard-nav target for a shell href.
 * The SW shell matcher only accepts empty search (`isOfflineShell`); with a query
 * (`?mes=`, `?rango=`, …) we strip it and go to the pathname so the cache hits.
 * Offline loses the query: the person sees the default snapshot for that path.
 */
export function offlineShellAssignUrl(href: string): string {
  const q = href.indexOf('?')
  if (q === -1) return href
  const pathname = href.slice(0, q)
  if (isShellPathname(pathname)) return pathname
  return href
}

/**
 * Soft Link (RSC) when online; document navigation when offline so the service worker shell cache hits.
 * Returns true if the soft navigation was cancelled (caller already assigned).
 */
export function handleOfflineShellClick(
  event: { preventDefault: () => void },
  href: string,
  online: boolean,
  assign: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): boolean {
  if (!shouldHardNavigateOffline(online)) return false
  event.preventDefault()
  assign(offlineShellAssignUrl(href))
  return true
}

/** @deprecated Prefer handleOfflineShellClick (same behavior; used by BottomNav and OfflineLink). */
export const handleOfflineTabClick = handleOfflineShellClick
