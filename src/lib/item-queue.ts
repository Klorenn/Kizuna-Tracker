/**
 * Steps (habit items) toggled without a connection. Same idea as offline-queue for plain habits:
 * kept on this device, sent when the connection returns (OfflineSync). One entry per item and day;
 * checking and unchecking the same step offline cancels out. Cleared on sign-out with the caches.
 *
 * The check_item / uncheck_item RPCs only apply to the server's "today", so only today's entries
 * are flushed; older ones are dropped.
 */
import { localDay } from '@/lib/offline-queue'

export { localDay }

export const ITEM_QUEUE_KEY = 'kizuna:offline-items'
export type ItemOfflineOp = 'check' | 'undo'
export type ItemOfflineEntry = { habitId: string; itemId: string; day: string; op: ItemOfflineOp }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What is stored, with anything malformed dropped. */
export function parseItemQueue(raw: string | null | undefined): ItemOfflineEntry[] {
  let list: unknown
  try {
    list = JSON.parse(raw ?? '[]')
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out: ItemOfflineEntry[] = []
  for (const e of list as Partial<ItemOfflineEntry>[]) {
    if (!e || typeof e.habitId !== 'string' || !UUID.test(e.habitId)) continue
    if (typeof e.itemId !== 'string' || !UUID.test(e.itemId)) continue
    if (typeof e.day !== 'string' || !DAY.test(e.day)) continue
    if (e.op !== 'check' && e.op !== 'undo') continue
    if (!out.some((o) => o.itemId === e.itemId && o.day === e.day)) {
      out.push({ habitId: e.habitId, itemId: e.itemId, day: e.day, op: e.op })
    }
  }
  return out
}

/** Adds a change; the opposite of one already waiting for that item and day cancels it. */
export function withItemEntry(queue: readonly ItemOfflineEntry[], entry: ItemOfflineEntry): ItemOfflineEntry[] {
  const existing = queue.find((e) => e.itemId === entry.itemId && e.day === entry.day)
  const rest = queue.filter((e) => e !== existing)
  if (existing && existing.op !== entry.op) return rest
  return [...rest, entry]
}

/** What the checklist should show for a step on a day: true/false while a change waits, else null. */
export function pendingChecked(queue: readonly ItemOfflineEntry[], itemId: string, day: string): boolean | null {
  const e = queue.find((x) => x.itemId === itemId && x.day === day)
  return e ? e.op === 'check' : null
}

/**
 * Overlay pending step flips onto a habit's items for a day.
 * Entries for other days or other habits are ignored.
 */
export function applyPendingItems<T extends { id: string; checked: boolean }>(
  items: readonly T[],
  queue: readonly ItemOfflineEntry[],
  day: string,
  habitId?: string,
): T[] {
  let changed = false
  const next = items.map((item) => {
    const pending = pendingChecked(
      habitId ? queue.filter((e) => e.habitId === habitId) : queue,
      item.id,
      day,
    )
    if (pending === null || pending === item.checked) return item
    changed = true
    return { ...item, checked: pending }
  })
  return changed ? next : (items as T[])
}

/** Only today's waiting steps can still be sent; the RPC has no day parameter. */
export function sendableItemAs(entry: ItemOfflineEntry, today: string): 'today' | null {
  return entry.day === today ? 'today' : null
}

// ---- the browser store (a tiny external store over localStorage) ----

const listeners = new Set<() => void>()
let cache: { raw: string | null; list: ItemOfflineEntry[] } | null = null

function read(): ItemOfflineEntry[] {
  if (typeof window === 'undefined') return EMPTY
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(ITEM_QUEUE_KEY)
  } catch {
    return EMPTY
  }
  if (!cache || cache.raw !== raw) cache = { raw, list: parseItemQueue(raw) }
  return cache.list
}
const EMPTY: ItemOfflineEntry[] = []

function write(list: ItemOfflineEntry[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(ITEM_QUEUE_KEY)
    else window.localStorage.setItem(ITEM_QUEUE_KEY, JSON.stringify(list))
  } catch {
    // storage blocked: the change only lives on this page
  }
  cache = null
  for (const l of listeners) l()
}

export const itemQueue = {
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
  add: (entry: ItemOfflineEntry) => write(withItemEntry(read(), entry)),
  remove: (entry: ItemOfflineEntry) =>
    write(read().filter((e) => !(e.itemId === entry.itemId && e.day === entry.day))),
  clear: () => write([]),
}
