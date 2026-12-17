/**
 * Typed snapshot of Hoy for offline: last habits + done state on this device (localStorage).
 * Written while online; read when offline so the list is real data, not only stale HTML.
 * Cleared on sign-out with the check-in / quantity queues.
 */

import { HABIT_COLORS, type HabitColor } from '@/domain/habit-colors'
import { LOG_TYPES, type LogType, type TodayLog } from '@/domain/logs'
import { HABIT_ICONS, type IconKey, type Visibility } from '@/domain/presets'
import type { QuantityConfig } from '@/domain/quantity'
import type { TodayItem, TodayRow } from '@/domain/today'
import type { Frequency } from '@/domain/types'
import { applyPendingItems, type ItemOfflineEntry } from '@/lib/item-queue'
import { pendingDone, type OfflineEntry } from '@/lib/offline-queue'
import { pendingPhoto, type PhotoPendingEntry } from '@/lib/photo-pending-queue'
import type { PendingSum } from '@/lib/quantity-queue'

export const TODAY_SNAPSHOT_KEY = 'kizuna:today-snapshot'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VIS: readonly Visibility[] = ['private', 'friends', 'public']

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage
  } catch {
    return null
  }
}

/** One habit row as Hoy paints it, plus today's check-in id when it exists. */
export type TodaySnapshotHabit = {
  id: string
  name: string
  icon: IconKey
  color: HabitColor
  visibility: Visibility
  requiresPhoto: boolean
  preset: string | null
  frequency: Frequency
  done: boolean
  restsToday: boolean
  frozenYesterday: boolean
  streak: number
  weekCount: number
  items: TodayItem[]
  logType: LogType
  log: TodayLog | null
  quantity: { config: QuantityConfig; total: number; entries: { id: string; amount: number; at: string }[] } | null
  checkinId: string | null
}

export type TodaySnapshot = {
  savedAt: string
  localDay: string
  timeZone: string
  habits: TodaySnapshotHabit[]
  doneCount: number
  total: number
  bestDailyStreak: number
}

/** Payload from the server render (capture adds `savedAt`). */
export type TodaySnapshotInput = Omit<TodaySnapshot, 'savedAt'>

function isIcon(v: unknown): v is IconKey {
  return typeof v === 'string' && (HABIT_ICONS as readonly string[]).includes(v)
}

function isColor(v: unknown): v is HabitColor {
  return typeof v === 'string' && (HABIT_COLORS as readonly string[]).includes(v)
}

function isVisibility(v: unknown): v is Visibility {
  return typeof v === 'string' && (VIS as readonly string[]).includes(v)
}

function isLogType(v: unknown): v is LogType {
  return typeof v === 'string' && (LOG_TYPES as readonly string[]).includes(v)
}

function isFrequency(v: unknown): v is Frequency {
  if (!v || typeof v !== 'object') return false
  const f = v as { type?: unknown; target?: unknown; weekdays?: unknown }
  if (f.type === 'weekly') return typeof f.target === 'number' && Number.isFinite(f.target)
  if (f.type === 'daily') {
    if (f.weekdays === undefined || f.weekdays === null) return true
    return Array.isArray(f.weekdays) && f.weekdays.every((d) => typeof d === 'number')
  }
  return false
}

function isItem(v: unknown): v is TodayItem {
  if (!v || typeof v !== 'object') return false
  const i = v as Partial<TodayItem>
  return (
    typeof i.id === 'string' &&
    UUID.test(i.id) &&
    typeof i.label === 'string' &&
    typeof i.requiresPhoto === 'boolean' &&
    typeof i.checked === 'boolean' &&
    (i.time === null || typeof i.time === 'string')
  )
}

function isQuantityConfig(v: unknown): v is QuantityConfig {
  if (!v || typeof v !== 'object') return false
  const c = v as Partial<QuantityConfig>
  return (
    typeof c.unit === 'string' &&
    (c.label === null || typeof c.label === 'string') &&
    typeof c.target === 'number' &&
    typeof c.step === 'number' &&
    (c.display === 'base' || c.display === 'glasses') &&
    typeof c.glassMl === 'number'
  )
}

function parseHabit(v: unknown): TodaySnapshotHabit | null {
  if (!v || typeof v !== 'object') return null
  const h = v as Partial<TodaySnapshotHabit>
  if (typeof h.id !== 'string' || !UUID.test(h.id)) return null
  if (typeof h.name !== 'string' || !h.name.trim()) return null
  if (!isIcon(h.icon) || !isColor(h.color) || !isVisibility(h.visibility)) return null
  if (typeof h.requiresPhoto !== 'boolean' || !isFrequency(h.frequency)) return null
  if (typeof h.done !== 'boolean' || typeof h.restsToday !== 'boolean' || typeof h.frozenYesterday !== 'boolean') {
    return null
  }
  if (typeof h.streak !== 'number' || typeof h.weekCount !== 'number') return null
  if (!Array.isArray(h.items) || !h.items.every(isItem)) return null
  if (!isLogType(h.logType)) return null
  if (h.preset !== null && typeof h.preset !== 'string') return null
  if (h.checkinId !== null && (typeof h.checkinId !== 'string' || !UUID.test(h.checkinId))) return null
  if (h.log !== null && (typeof h.log !== 'object' || h.log === undefined)) return null

  let quantity: TodaySnapshotHabit['quantity'] = null
  if (h.quantity != null) {
    if (typeof h.quantity !== 'object' || !isQuantityConfig(h.quantity.config) || typeof h.quantity.total !== 'number') {
      return null
    }
    const entries = Array.isArray(h.quantity.entries) ? h.quantity.entries : []
    quantity = {
      config: h.quantity.config,
      total: h.quantity.total,
      entries: entries.filter(
        (e): e is { id: string; amount: number; at: string } =>
          !!e &&
          typeof e === 'object' &&
          typeof (e as { id?: unknown }).id === 'string' &&
          typeof (e as { amount?: unknown }).amount === 'number' &&
          typeof (e as { at?: unknown }).at === 'string',
      ),
    }
  }

  return {
    id: h.id,
    name: h.name,
    icon: h.icon,
    color: h.color,
    visibility: h.visibility,
    requiresPhoto: h.requiresPhoto,
    preset: h.preset ?? null,
    frequency: h.frequency,
    done: h.done,
    restsToday: h.restsToday,
    frozenYesterday: h.frozenYesterday,
    streak: h.streak,
    weekCount: h.weekCount,
    items: h.items,
    logType: h.logType,
    log: (h.log as TodayLog | null) ?? null,
    quantity,
    checkinId: h.checkinId ?? null,
  }
}

/** What is stored, or null when missing / garbage. */
export function parseTodaySnapshot(raw: string | null | undefined): TodaySnapshot | null {
  let data: unknown
  try {
    data = JSON.parse(raw ?? '')
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const s = data as Partial<TodaySnapshot>
  if (typeof s.savedAt !== 'string' || !s.savedAt) return null
  if (typeof s.localDay !== 'string' || !DAY.test(s.localDay)) return null
  if (typeof s.timeZone !== 'string' || !s.timeZone) return null
  if (!Array.isArray(s.habits)) return null
  if (typeof s.doneCount !== 'number' || typeof s.total !== 'number' || typeof s.bestDailyStreak !== 'number') {
    return null
  }
  const habits: TodaySnapshotHabit[] = []
  for (const row of s.habits) {
    const h = parseHabit(row)
    if (h) habits.push(h)
  }
  // a payload whose every habit was junk is still usable (empty day), as long as the envelope is ok
  if (s.habits.length > 0 && habits.length === 0) return null
  return {
    savedAt: s.savedAt,
    localDay: s.localDay,
    timeZone: s.timeZone,
    habits,
    doneCount: s.doneCount,
    total: s.total,
    bestDailyStreak: s.bestDailyStreak,
  }
}

export function writeTodaySnapshot(
  data: TodaySnapshot | (TodaySnapshotInput & { savedAt?: string }),
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return
  const savedAt = 'savedAt' in data && data.savedAt ? data.savedAt : new Date().toISOString()
  const snap: TodaySnapshot = {
    savedAt,
    localDay: data.localDay,
    timeZone: data.timeZone,
    habits: data.habits,
    doneCount: data.doneCount,
    total: data.total,
    bestDailyStreak: data.bestDailyStreak,
  }
  try {
    storage.setItem(TODAY_SNAPSHOT_KEY, JSON.stringify(snap))
  } catch {
    // storage blocked / full
  }
}

export function readTodaySnapshot(storage: StorageLike | null = defaultStorage()): TodaySnapshot | null {
  if (!storage) return null
  try {
    return parseTodaySnapshot(storage.getItem(TODAY_SNAPSHOT_KEY))
  } catch {
    return null
  }
}

export function clearTodaySnapshot(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(TODAY_SNAPSHOT_KEY)
  } catch {
    // ignore
  }
}

/** Build the capture payload from Hoy's rendered rows. */
export function todaySnapshotFromRows(input: {
  localDay: string
  timeZone: string
  rows: TodayRow[]
  checkinByHabit: ReadonlyMap<string, string> | Record<string, string | null | undefined>
  doneCount: number
  total: number
  bestDailyStreak: number
}): TodaySnapshotInput {
  const checkinOf = (id: string): string | null => {
    const src = input.checkinByHabit
    if (src instanceof Map) return src.get(id) ?? null
    const v = (src as Record<string, string | null | undefined>)[id]
    return typeof v === 'string' ? v : null
  }
  return {
    localDay: input.localDay,
    timeZone: input.timeZone,
    habits: input.rows.map((row) => ({
      id: row.id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      visibility: row.visibility,
      requiresPhoto: row.requiresPhoto,
      preset: row.preset,
      frequency: row.frequency,
      done: row.done,
      restsToday: row.restsToday,
      frozenYesterday: row.frozenYesterday,
      streak: row.streak,
      weekCount: row.weekCount,
      items: row.items,
      logType: row.logType,
      log: row.log,
      quantity: row.quantity,
      checkinId: checkinOf(row.id),
    })),
    doneCount: input.doneCount,
    total: input.total,
    bestDailyStreak: input.bestDailyStreak,
  }
}

/** HabitRow's `row` prop from a snapshot habit (drops checkinId). */
export function snapshotHabitToRow(h: TodaySnapshotHabit): TodayRow {
  const { checkinId: _c, ...row } = h
  return row
}

/**
 * Overlay offline queues onto a snapshot for the device's local day.
 * Quantity totals include pending sums (for counts / tests); HabitRow still applies pendingDone /
 * pending steps, and QuantityControl still adds pending on top of the server total — when feeding
 * HabitRow, prefer the raw snapshot habits so quantity is not double-counted.
 */
export function hydrateTodaySnapshot(
  snapshot: TodaySnapshot,
  opts: {
    deviceDay: string
    queue: readonly OfflineEntry[]
    pendingSums: readonly PendingSum[]
    itemQueue?: readonly ItemOfflineEntry[]
    photoPending?: readonly PhotoPendingEntry[]
  },
): {
  sameDay: boolean
  habits: TodaySnapshotHabit[]
  doneCount: number
  total: number
} {
  const sameDay = snapshot.localDay === opts.deviceDay
  const pendingExtra = new Map<string, number>()
  const itemQueue = opts.itemQueue ?? []
  const photoPending = opts.photoPending ?? []
  if (sameDay) {
    for (const s of opts.pendingSums) {
      pendingExtra.set(s.habitId, (pendingExtra.get(s.habitId) ?? 0) + s.amount)
    }
  }
  const habits = snapshot.habits.map((h) => {
    const pending = sameDay ? pendingDone(opts.queue, h.id, opts.deviceDay) : null
    const photoWait =
      sameDay && !h.done && pendingPhoto(photoPending, h.id, opts.deviceDay) ? true : null
    const items = sameDay ? applyPendingItems(h.items, itemQueue, opts.deviceDay, h.id) : h.items
    const doneFromItems = sameDay && items.length > 0 ? items.every((i) => i.checked) : null
    const extra = pendingExtra.get(h.id) ?? 0
    const quantity =
      h.quantity && extra > 0
        ? { ...h.quantity, total: Math.round((h.quantity.total + extra) * 100) / 100 }
        : h.quantity
    return {
      ...h,
      items,
      done: pending ?? photoWait ?? doneFromItems ?? h.done,
      quantity,
    }
  })
  const counted = habits.filter((r) => !r.restsToday || r.done)
  return {
    sameDay,
    habits,
    doneCount: counted.filter((r) => r.done).length,
    total: counted.length,
  }
}

/** Short banner: «Datos de 14:30» (device local clock). */
export function snapshotAgeLabel(savedAt: string, now: Date = new Date()): string {
  const at = new Date(savedAt)
  if (Number.isNaN(at.getTime())) return 'Datos guardados en este dispositivo'
  const p = (n: number) => String(n).padStart(2, '0')
  const time = `${p(at.getHours())}:${p(at.getMinutes())}`
  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate()
  if (sameDay) return `Datos de ${time}`
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `Datos de ${at.getDate()} ${months[at.getMonth()]} · ${time}`
}
