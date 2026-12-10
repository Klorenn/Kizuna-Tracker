import type { LocalDate } from './types'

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
    const list = byHabit.get(row.habit_id)
    if (list) list.push(row.local_date)
    else byHabit.set(row.habit_id, [row.local_date])
  }
  for (const list of byHabit.values()) list.sort()
  return { allowance: r.allowance, used: r.used, left: Math.max(0, r.allowance - r.used), byHabit }
}

export function freezesLeftCopy(left: number): string {
  if (left <= 0) return 'No te quedan protectores este mes'
  return left === 1 ? 'Te queda 1 protector este mes' : `Te quedan ${left} protectores este mes`
}

export const FREEZE_EXPLAINER =
  'Si fallas un día que te toca, un protector ❄️ salva tu racha solo. No cuenta en retos ni grupos.'
