/** Errors that say nothing about our code. Used by the client before sending and again by the server. */
const EXTENSION = /(?:chrome|moz|safari|safari-web)-extension:\/\//
const RESIZE = /ResizeObserver loop/i
const ABORT = /AbortError|aborted a request|signal is aborted|operation was aborted|request was aborted/i
const OPAQUE = /^Script error\.?$/i
const NAV_NETWORK = /^(?:TypeError: )?(?:Load failed|Failed to fetch|NetworkError when attempting to fetch resource\.?)$/i
/** Next.js navigation: redirect() rejects the action promise; that is not a crash. */
const NEXT_REDIRECT = /(?:^|:\s*)NEXT_REDIRECT\b/
/** React streaming cleanup after a navigation: the placeholder node is already gone. */
const STREAM_PARENT = /Cannot read properties of null \(reading 'parentNode'\)/
const STREAM_FRAME = /\$RS\b/

export function isNoise(e: { message: string; stack?: string | null; navigating?: boolean }): boolean {
  const msg = e.message.trim()
  const stack = e.stack ?? ''
  if (EXTENSION.test(stack) || EXTENSION.test(msg)) return true
  if (RESIZE.test(msg) || ABORT.test(msg) || OPAQUE.test(msg)) return true
  if (NEXT_REDIRECT.test(msg)) return true
  if (STREAM_PARENT.test(msg) && STREAM_FRAME.test(stack)) return true
  return e.navigating === true && NAV_NETWORK.test(msg)
}
