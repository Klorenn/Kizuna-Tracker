/** The slice of `navigator` the share button uses (injected so tests can check the call order). */
export type ShareNav = {
  share?: (data: { title: string; url: string }) => Promise<void>
  clipboard?: { writeText(text: string): Promise<void> }
}

export type ShareOutcome = 'shared' | 'copied' | 'aborted' | 'failed'

/**
 * Share sheet, else clipboard. Both are called BEFORE any await: browsers (and the Android WebView
 * most of all) only allow them inside the user's tap, so the URL must already be known at click time.
 */
export function shareLink(nav: ShareNav, url: string, title: string): Promise<ShareOutcome> {
  try {
    if (typeof nav.share === 'function') {
      return nav.share({ title, url }).then(
        (): ShareOutcome => 'shared',
        (e): ShareOutcome => (e instanceof DOMException && e.name === 'AbortError' ? 'aborted' : 'failed'),
      )
    }
    if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(url).then(
        (): ShareOutcome => 'copied',
        (): ShareOutcome => 'failed',
      )
    }
  } catch {
    // a synchronous throw (permissions policy) is a failure like any other
  }
  return Promise.resolve('failed')
}

/** Clipboard only (the "Copiar" button next to the fallback link). */
export function copyLink(nav: ShareNav, url: string): Promise<boolean> {
  try {
    if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(url).then(
        () => true,
        () => false,
      )
    }
  } catch {
    // fall through
  }
  return Promise.resolve(false)
}
