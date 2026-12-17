/**
 * Photo habits marked offline without uploading: local "hecho · foto pendiente".
 * Not flushed by OfflineSync (the server only accepts a photo check-in). Cleared when the
 * photo lands, the person undoes, the day changes, or they sign out.
 */
import { localDay } from '@/lib/offline-queue'

export { localDay }

export const PHOTO_PENDING_KEY = 'kizuna:photo-pending'
export type PhotoPendingEntry = { habitId: string; day: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What is stored, with anything malformed dropped. */
export function parsePhotoPending(raw: string | null | undefined): PhotoPendingEntry[] {
  let list: unknown
  try {
    list = JSON.parse(raw ?? '[]')
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out: PhotoPendingEntry[] = []
  for (const e of list as Partial<PhotoPendingEntry>[]) {
    if (!e || typeof e.habitId !== 'string' || !UUID.test(e.habitId)) continue
    if (typeof e.day !== 'string' || !DAY.test(e.day)) continue
    if (!out.some((o) => o.habitId === e.habitId && o.day === e.day)) {
      out.push({ habitId: e.habitId, day: e.day })
    }
  }
  return out
}

/** Adds a pending photo mark; the same habit+day is kept once. */
export function withPhotoPending(
  queue: readonly PhotoPendingEntry[],
  entry: PhotoPendingEntry,
): PhotoPendingEntry[] {
  if (queue.some((e) => e.habitId === entry.habitId && e.day === entry.day)) return [...queue]
  return [...queue, entry]
}

/** Removes one pending mark. */
export function withoutPhotoPending(
  queue: readonly PhotoPendingEntry[],
  entry: PhotoPendingEntry,
): PhotoPendingEntry[] {
  return queue.filter((e) => !(e.habitId === entry.habitId && e.day === entry.day))
}

/** True while this habit+day waits for a photo; null when nothing is pending. */
export function pendingPhoto(
  queue: readonly PhotoPendingEntry[],
  habitId: string,
  day: string,
): boolean {
  return queue.some((e) => e.habitId === habitId && e.day === day)
}

// ---- the browser store (localStorage) ----

const listeners = new Set<() => void>()
let cache: { raw: string | null; list: PhotoPendingEntry[] } | null = null

function read(): PhotoPendingEntry[] {
  if (typeof window === 'undefined') return EMPTY
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(PHOTO_PENDING_KEY)
  } catch {
    return EMPTY
  }
  if (!cache || cache.raw !== raw) cache = { raw, list: parsePhotoPending(raw) }
  return cache.list
}
const EMPTY: PhotoPendingEntry[] = []

function write(list: PhotoPendingEntry[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(PHOTO_PENDING_KEY)
    else window.localStorage.setItem(PHOTO_PENDING_KEY, JSON.stringify(list))
  } catch {
    // storage blocked: the change only lives on this page
  }
  cache = null
  for (const l of listeners) l()
}

export const photoPendingQueue = {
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
  add: (entry: PhotoPendingEntry) => write(withPhotoPending(read(), entry)),
  remove: (entry: PhotoPendingEntry) => write(withoutPhotoPending(read(), entry)),
  clear: () => write([]),
}
