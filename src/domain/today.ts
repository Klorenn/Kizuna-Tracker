import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { addDays, weekStart } from './dates'
import { toHabitColor, type HabitColor } from './habit-colors'
import { LOG_TYPES, logSubtitle, type LogType, type TodayLog } from './logs'
import { QUANTITY_UNITS, type QuantityConfig, type QuantityUnit } from './quantity'
import { formatDuration } from './time'
import type { IconKey, Visibility } from './presets'
import { dailyStreak, weeklyStreak } from './streaks'
import type { Frequency, LocalDate } from './types'
import { frequencyFromRow, scheduledOn, weekdaysLabel, type Schedule } from './weekdays'

export type HabitInput = {
  id: string
  name: string
  icon: string
  visibility: string
  requires_photo: boolean
  frequency_type: string
  target_per_week: number | null
  /** ISO weekdays a daily habit is due (null or absent = every day; older readers omit it) */
  weekdays?: number[] | null
  color?: string | null
  preset?: string | null
  log_type?: string | null
  quantity_unit?: string | null
  quantity_label?: string | null
  quantity_target?: number | null
  quantity_step?: number | null
  quantity_display?: string | null
  glass_ml?: number | null
}
export type ItemInput = {
  id: string
  habit_id: string
  label: string
  position: number
  requires_photo: boolean
}
export type CheckinInput = { habit_id: string; local_date: LocalDate }
export type ItemCheckInput = { item_id: string; local_date: LocalDate; created_at: string }

export type TodayItem = {
  id: string
  label: string
  requiresPhoto: boolean
  checked: boolean
  time: string | null
}
export type TodayRow = {
  id: string
  name: string
  icon: IconKey
  color: HabitColor
  visibility: Visibility
  requiresPhoto: boolean
  preset: string | null
  frequency: Frequency
  done: boolean
  /** a daily habit on one of its rest days: not pending, out of the day's total unless done (a bonus) */
  restsToday: boolean
  /** yesterday was missed and a streak freeze protected it */
  frozenYesterday: boolean
  streak: number
  weekCount: number
  items: TodayItem[]
  logType: LogType
  /** today's log of this habit (reading or workout), if any */
  log: TodayLog | null
  /** a quantity habit's goal, running total and today's sums; null for every other log type */
  quantity: { config: QuantityConfig; total: number; entries: { id: string; amount: number; at: string }[] } | null
}

export function buildToday(input: {
  habits: HabitInput[]
  items: ItemInput[]
  checkins: CheckinInput[]
  itemChecks: ItemCheckInput[]
  /** today's logs by habit_id (several when the log type changed after logging) */
  logs?: Record<string, TodayLog | TodayLog[]>
  /** today's quantity sums by habit_id, oldest first */
  quantity?: Record<string, { id: string; amount: number; at: string }[]>
  /** streak-freeze dates by habit_id (claim_streak_freezes); absent = none */
  frozen?: Map<string, LocalDate[]>
  /** weekday history by habit_id: past days are judged by the days in force then */
  schedules?: Map<string, Schedule>
  today: LocalDate
  timeZone: string
}): { rows: TodayRow[]; doneCount: number; total: number; bestDailyStreak: number } {
  const { today, timeZone } = input
  const monday = weekStart(today)
  const sunday = addDays(monday, 6)
  const checkedToday = new Map(
    input.itemChecks.filter((c) => c.local_date === today).map((c) => [c.item_id, c.created_at]),
  )

  const rows: TodayRow[] = input.habits.map((h) => {
    const frequency: Frequency = frequencyFromRow(h)
    const dates = input.checkins.filter((c) => c.habit_id === h.id).map((c) => c.local_date)
    const frozen = input.frozen?.get(h.id) ?? []
    const streak =
      frequency.type === 'daily'
        ? dailyStreak(dates, today, { weekdays: frequency.weekdays, frozen, schedule: input.schedules?.get(h.id) })
        : weeklyStreak(dates, frequency.target, today)
    const weekCount = new Set(dates.filter((d) => d >= monday && d <= sunday)).size
    const items = input.items
      .filter((i) => i.habit_id === h.id)
      .sort((a, b) => a.position - b.position)
      .map((i) => {
        const at = checkedToday.get(i.id)
        return {
          id: i.id,
          label: i.label,
          requiresPhoto: i.requires_photo,
          checked: at !== undefined,
          time: at ? format(new TZDate(new Date(at), timeZone), 'H:mm') : null,
        }
      })
    return {
      id: h.id,
      name: h.name,
      icon: h.icon as IconKey,
      color: toHabitColor(h.color),
      visibility: h.visibility as Visibility,
      requiresPhoto: h.requires_photo,
      preset: h.preset ?? null,
      frequency,
      done: dates.includes(today),
      restsToday: !scheduledOn(frequency, today),
      frozenYesterday: frequency.type === 'daily' && frozen.includes(addDays(today, -1)),
      streak,
      weekCount,
      items,
      logType: toLogType(h.log_type),
      log: pickLog(input.logs?.[h.id], toLogType(h.log_type)),
      quantity: quantityOf(h, input.quantity?.[h.id] ?? []),
    }
  })

  const dailyStreaks = rows.filter((r) => r.frequency.type === 'daily').map((r) => r.streak)
  // a habit resting today only joins the day's count when done anyway (a bonus never lowers the ratio)
  const counted = rows.filter((r) => !r.restsToday || r.done)
  return {
    rows,
    doneCount: counted.filter((r) => r.done).length,
    total: counted.length,
    bestDailyStreak: dailyStreaks.length ? Math.max(...dailyStreaks) : 0,
  }
}

/** The goal stored on a quantity habit's columns; null for any other log type. */
export function quantityConfigOf(
  h: Pick<
    HabitInput,
    'log_type' | 'quantity_unit' | 'quantity_label' | 'quantity_target' | 'quantity_step' | 'quantity_display' | 'glass_ml'
  >,
): QuantityConfig | null {
  if (h.log_type !== 'quantity' || !QUANTITY_UNITS.includes(h.quantity_unit as QuantityUnit)) return null
  if (h.quantity_target == null || h.quantity_step == null) return null
  return {
    unit: h.quantity_unit as QuantityUnit,
    label: h.quantity_label ?? null,
    target: Number(h.quantity_target),
    step: Number(h.quantity_step),
    display: h.quantity_display === 'glasses' ? 'glasses' : 'base',
    glassMl: h.glass_ml ?? 250,
  }
}

/** The goal of a quantity habit and today's sums. The total counts sums only: `done` follows the check-in. */
function quantityOf(h: HabitInput, entries: { id: string; amount: number; at: string }[]): TodayRow['quantity'] {
  const config = quantityConfigOf(h)
  if (!config) return null
  const total = Math.round(entries.reduce((sum, e) => sum + e.amount, 0) * 100) / 100
  return { config, total, entries }
}

/** The log whose kind matches the habit's log type, else whichever exists (first). */
function pickLog(logs: TodayLog | TodayLog[] | undefined, logType: LogType): TodayLog | null {
  const list = logs === undefined ? [] : Array.isArray(logs) ? logs : [logs]
  return list.find((l) => l.kind === logType) ?? list[0] ?? null
}

function undoLoses(log: TodayLog): string {
  switch (log.kind) {
    case 'reading':
      return 'Se borrará también la lectura de hoy.'
    case 'workout':
      return 'Se borrará también el entrenamiento de hoy.'
    case 'time':
      return `Se borrará también el tiempo de hoy (${formatDuration(log.minutes)}).`
    case 'watch':
      return 'Se borrará también lo que viste hoy.'
    case 'quantity':
      return 'Se borrará también la cantidad de hoy.'
    case 'cardio':
      return log.entries.length === 1
        ? 'Se borrará también la salida de hoy.'
        : `Se borrarán también las ${log.entries.length} salidas de hoy.`
  }
}

/**
 * Undoing a check-in deletes its log (cascade). Ask whenever a log exists, whatever the habit's
 * current log type, and name the log that is actually there. Null: undo right away.
 */
export function undoLosesCopy(row: Pick<TodayRow, 'log'>): string | null {
  return row.log ? undoLoses(row.log) : null
}

const toLogType = (v: string | null | undefined): LogType =>
  (LOG_TYPES as readonly string[]).includes(v ?? '') ? (v as LogType) : 'none'

/**
 * The row's second line without its log or quantity progress (a quantity habit's control shows
 * the running number itself, optimistic, so the row does not repeat a stale one).
 */
export function baseSubtitle(row: TodayRow): string {
  if (row.frequency.type === 'weekly') {
    return `${row.weekCount} de ${row.frequency.target} esta semana`
  }
  if (row.restsToday && !row.done) return 'Hoy descansa'
  const days = row.frequency.weekdays ? weekdaysLabel(row.frequency.weekdays) : 'Diario'
  return row.items.length > 0 ? `${days} · ${row.items.length} pasos` : days
}

export function habitSubtitle(row: TodayRow): string {
  if (row.quantity) {
    return logSubtitle({ kind: 'quantity', total: row.quantity.total, config: row.quantity.config, done: row.done })
  }
  return row.log ? logSubtitle(row.log) : baseSubtitle(row)
}
