import type { LocalDate } from './types'
import { parseSchedule, type Schedule } from './weekdays'

/** No freeze exists before the feature launched (mirror of `streak_freeze_floor()` in SQL). */
export const FREEZE_LAUNCH_DATE: LocalDate = '2026-12-10'

/** What every viewer of a habit needs to count its streak like the owner: freezes and day history. */
export type StreakExtras = {
  /** frozen local dates by habit id, oldest first */
  frozen: Map<string, LocalDate[]>
  /** weekday history by habit id */
  schedules: Map<string, Schedule>
}

/** Freezes per calendar month (the user's local month of the missed day). */
export const FREEZES_FREE = 1
export const FREEZES_PLUS = 3

export type FreezeClaim = {
  allowance: number
  used: number
  /** what is left this month, never below 0 */
  left: number
  /** frozen local dates by habit id, oldest first */
  byHabit: Map<string, LocalDate[]>
  /** weekday history by habit id */
  schedules: Map<string, Schedule>
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The answer of `claim_streak_freezes()`. Anything malformed is null (the screen shows no freezes). */
export function parseFreezeClaim(raw: unknown): FreezeClaim | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.allowance !== 'number' || typeof r.used !== 'number') return null
  if (!Number.isFinite(r.allowance) || !Number.isFinite(r.used)) return null
  const byHabit = new Map<string, LocalDate[]>()
  for (const f of Array.isArray(r.freezes) ? r.freezes : []) {
    const row = (f ?? {}) as Record<string, unknown>
    if (typeof row.habit_id !== 'string' || typeof row.local_date !== 'string' || !DATE.test(row.local_date)) continue
    if (row.local_date < FREEZE_LAUNCH_DATE) continue
    const list = byHabit.get(row.habit_id)
    if (list) list.push(row.local_date)
    else byHabit.set(row.habit_id, [row.local_date])
  }
  for (const list of byHabit.values()) list.sort()
  const grouped = new Map<string, unknown[]>()
  for (const f of Array.isArray(r.schedules) ? r.schedules : []) {
    const row = (f ?? {}) as Record<string, unknown>
    if (typeof row.habit_id !== 'string') continue
    const list = grouped.get(row.habit_id)
    if (list) list.push(row)
    else grouped.set(row.habit_id, [row])
  }
  const schedules = new Map([...grouped].map(([id, rows]) => [id, parseSchedule(rows)] as const))
  return { allowance: r.allowance, used: r.used, left: Math.max(0, r.allowance - r.used), byHabit, schedules }
}

/** Frozen dates of one habit as stored or sent: valid, on or after the launch, sorted. */
export function parseFrozen(raw: unknown): LocalDate[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((d): d is string => typeof d === 'string' && DATE.test(d) && d >= FREEZE_LAUNCH_DATE).sort()
}

/** Rows of `habit_streak_extras` ({habit_id, frozen, schedules}). Anything malformed is skipped. */
export function parseStreakExtras(raw: unknown): StreakExtras {
  const out: StreakExtras = { frozen: new Map(), schedules: new Map() }
  if (!Array.isArray(raw)) return out
  for (const r of raw) {
    const row = (r ?? {}) as Record<string, unknown>
    if (typeof row.habit_id !== 'string') continue
    out.frozen.set(row.habit_id, parseFrozen(row.frozen))
    out.schedules.set(row.habit_id, parseSchedule(row.schedules))
  }
  return out
}

export function freezesLeftCopy(left: number): string {
  if (left <= 0) return 'No te quedan protectores este mes'
  return left === 1 ? 'Te queda 1 protector este mes' : `Te quedan ${left} protectores este mes`
}

export const FREEZE_EXPLAINER =
  'Si fallas un día que te toca, un protector ❄️ salva tu racha solo. No cuenta en retos ni grupos.'
