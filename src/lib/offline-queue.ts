/**
 * Check-ins made without a connection. A plain habit (no photo, steps or log sheet) can be marked or
 * unmarked offline: the change is kept on this device and sent when the connection returns
 * (OfflineSync). One entry per habit and day says "the opposite of what the server has"; marking and
 * unmarking the same habit while offline cancels out. Cleared on sign-out with the caches.
 */
export const OFFLINE_QUEUE_KEY = 'kizuna:offline-checkins'
export type OfflineOp = 'check' | 'undo'
export type OfflineEntry = { habitId: string; day: string; op: OfflineOp }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The device's local date as `YYYY-MM-DD`. */
export function localDay(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** What is stored, with anything malformed dropped. */
export function parseQueue(raw: string | null | undefined): OfflineEntry[] {
  let list: unknown
  try {
    list = JSON.parse(raw ?? '[]')
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out: OfflineEntry[] = []
  for (const e of list as Partial<OfflineEntry>[]) {
    if (!e || typeof e.habitId !== 'string' || !UUID.test(e.habitId)) continue
    if (typeof e.day !== 'string' || !DAY.test(e.day)) continue
    if (e.op !== 'check' && e.op !== 'undo') continue
    if (!out.some((o) => o.habitId === e.habitId && o.day === e.day)) out.push({ habitId: e.habitId, day: e.day, op: e.op })
  }
  return out
}

/** Adds a change; the opposite of one already waiting for that habit and day cancels it. */
export function withEntry(queue: readonly OfflineEntry[], entry: OfflineEntry): OfflineEntry[] {
  const existing = queue.find((e) => e.habitId === entry.habitId && e.day === entry.day)
  const rest = queue.filter((e) => e !== existing)
  if (existing && existing.op !== entry.op) return rest
  return [...rest, entry]
}

/** What the row should show for a habit on a day: true/false while a change waits, else null. */
export function pendingDone(queue: readonly OfflineEntry[], habitId: string, day: string): boolean | null {
  const e = queue.find((x) => x.habitId === habitId && x.day === day)
  return e ? e.op === 'check' : null
}

/** Which day a waiting change can still be sent for; older ones can no longer be saved. */
export function sendableAs(entry: OfflineEntry, today: string): 'today' | 'yesterday' | null {
  if (entry.day === today) return 'today'
  const d = new Date(`${today}T12:00:00`)
  d.setDate(d.getDate() - 1)
  return entry.day === localDay(d) ? 'yesterday' : null
}

// ---- the browser store (a tiny external store over localStorage) ----

const listeners = new Set<() => void>()
let cache: { raw: string | null; list: OfflineEntry[] } | null = null

function read(): OfflineEntry[] {
  if (typeof window === 'undefined') return EMPTY
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY)
  } catch {
    return EMPTY
  }
  if (!cache || cache.raw !== raw) cache = { raw, list: parseQueue(raw) }
  return cache.list
}
const EMPTY: OfflineEntry[] = []

function write(list: OfflineEntry[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(OFFLINE_QUEUE_KEY)
    else window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list))
  } catch {
    // storage blocked: the change only lives on this page
  }
  cache = null
  for (const l of listeners) l()
}

export const offlineQueue = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    window.addEventListener('storage', listener)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', listener)
    }
  },
  get: read,
  serverSnapshot: () => EMPTY,
  add: (entry: OfflineEntry) => write(withEntry(read(), entry)),
  remove: (entry: OfflineEntry) => write(read().filter((e) => !(e.habitId === entry.habitId && e.day === entry.day))),
  clear: () => write([]),
}

/** A failed call that means "no connection" rather than a refusal from the server. */
export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}
