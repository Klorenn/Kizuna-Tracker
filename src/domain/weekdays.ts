import type { Frequency, LocalDate, Weekday } from './types'

export const ALL_WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7]
/** Spanish one-letter days, Monday first (X = miércoles). */
export const WEEKDAY_SHORT: Record<Weekday, string> = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' }
export const WEEKDAY_NAME: Record<Weekday, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábado',
  7: 'domingo',
}

/** ISO weekday of a local date (computed in UTC: a LocalDate has no zone). */
export function isoWeekday(d: LocalDate): Weekday {
  const [y, m, day] = d.split('-').map(Number)
  const js = new Date(Date.UTC(y, m - 1, day)).getUTCDay()
  return (js === 0 ? 7 : js) as Weekday
}

/** No weekdays = every day is due. */
export function isScheduled(weekdays: readonly number[] | null | undefined, d: LocalDate): boolean {
  return !weekdays || weekdays.length === 0 || weekdays.includes(isoWeekday(d))
}

/** A daily habit on its rest day is not due; a weekly habit counts its week, so any day is fine. */
export function scheduledOn(frequency: Frequency, d: LocalDate): boolean {
  return frequency.type === 'weekly' || isScheduled(frequency.weekdays, d)
}

/** Unique, sorted, only 1..7. */
export function normalizeWeekdays(list: readonly unknown[] | null | undefined): Weekday[] {
  const set = new Set<Weekday>()
  for (const v of list ?? []) {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 7) set.add(v as Weekday)
  }
  return [...set].sort((a, b) => a - b)
}

/** Turns a day on or off, kept sorted; the last day on stays on (a habit is due at least once a week). */
export function toggleWeekday(days: readonly Weekday[], day: Weekday): Weekday[] {
  if (days.includes(day)) return days.length <= 1 ? [...days] : days.filter((d) => d !== day)
  return normalizeWeekdays([...days, day])
}

/** What `habits.weekdays` stores: null for every day (all seven too) and for weekly habits. */
export function weekdaysForDb(frequency: Frequency): Weekday[] | null {
  if (frequency.type !== 'daily' || !frequency.weekdays) return null
  const days = normalizeWeekdays(frequency.weekdays)
  return days.length === 0 || days.length === 7 ? null : days
}

/** "L · X · V", with names for the usual sets. */
export function weekdaysLabel(weekdays: readonly number[]): string {
  const days = normalizeWeekdays(weekdays)
  const key = days.join('')
  if (key === '12345') return 'Lunes a viernes'
  if (key === '67') return 'Fines de semana'
  if (key === '1234567') return 'Todos los días'
  return days.map((d) => WEEKDAY_SHORT[d]).join(' · ')
}

/**
 * A habit row's frequency. `weekdays` is optional: rows read without the column (older readers)
 * are plain daily.
 */
export function frequencyFromRow(row: {
  frequency_type: string
  target_per_week: number | null
  weekdays?: readonly number[] | null
}): Frequency {
  if (row.frequency_type === 'weekly') return { type: 'weekly', target: row.target_per_week ?? 1 }
  const days = normalizeWeekdays(row.weekdays)
  return days.length > 0 && days.length < 7 ? { type: 'daily', weekdays: days } : { type: 'daily' }
}

/**
 * A habit's weekday history, oldest first: each entry is in force from `from` (a local date) until
 * the next one. `weekdays` null = every day. Built from `habit_schedules`.
 */
export type Schedule = { from: LocalDate; weekdays: Weekday[] | null }[]

/**
 * The days in force on `d`: the latest entry from that day or before; before the first entry, the
 * first one. Undefined when there is no history (callers then use the habit's current days).
 */
export function weekdaysOn(schedule: Schedule | undefined, d: LocalDate): Weekday[] | null | undefined {
  if (!schedule || schedule.length === 0) return undefined
  let found = schedule[0].weekdays
  for (const s of schedule) {
    if (s.from <= d) found = s.weekdays
    else break
  }
  return found
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** `[{from, weekdays}]` from the database, sorted; malformed entries dropped. */
export function parseSchedule(raw: unknown): Schedule {
  if (!Array.isArray(raw)) return []
  const out: Schedule = []
  for (const r of raw) {
    const row = (r ?? {}) as Record<string, unknown>
    if (typeof row.from !== 'string' || !DATE_RE.test(row.from)) continue
    const days = Array.isArray(row.weekdays) ? normalizeWeekdays(row.weekdays) : []
    out.push({ from: row.from, weekdays: days.length > 0 && days.length < 7 ? days : null })
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
}

/** Due on `d`: by the schedule in force that day when there is a history, else by `weekdays`. */
export function isDueOn(d: LocalDate, weekdays: readonly number[] | null | undefined, schedule?: Schedule): boolean {
  const then = weekdaysOn(schedule, d)
  return isScheduled(then === undefined ? weekdays : then, d)
}
