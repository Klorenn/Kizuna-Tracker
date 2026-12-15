/** When offline, BottomNav must hard-navigate so the SW sees mode=navigate and can serve shell HTML. */
export function shouldHardNavigateOffline(online: boolean): boolean {
  return !online
}

/**
 * Soft Link (RSC) when online; document navigation when offline so the service worker shell cache hits.
 * Returns true if the soft navigation was cancelled (caller already assigned).
 */
export function handleOfflineTabClick(
  event: { preventDefault: () => void },
  href: string,
  online: boolean,
  assign: (url: string) => void = (url) => {
    window.location.assign(url)
  },
): boolean {
  if (!shouldHardNavigateOffline(online)) return false
  event.preventDefault()
  assign(href)
  return true
}
