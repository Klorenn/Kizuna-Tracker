import { addDays, weekStart } from '@/domain/dates'
import { habitStreaks } from '@/domain/streaks'
import { frequencyFromRow, type Schedule } from '@/domain/weekdays'
import type { LocalDate } from '@/domain/types'

/** The last `weeks` Monday-to-Sunday weeks (oldest first, current last), zeros included. Distinct dates only. */
export function weeklyCounts(
  dates: LocalDate[],
  weeks: number,
  today: LocalDate,
): { weekStart: LocalDate; count: number }[] {
  const unique = new Set(dates)
  const current = weekStart(today)
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i))
    const end = addDays(start, 6)
    let count = 0
    for (const d of unique) if (d >= start && d <= end) count++
    return { weekStart: start, count }
  })
}

/** The last `months` calendar months as `YYYY-MM` (oldest first, current last), zeros included. */
export function monthlyCounts(
  dates: LocalDate[],
  months: number,
  today: LocalDate,
): { month: string; count: number }[] {
  const unique = new Set(dates)
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7)) - 1
  return Array.from({ length: months }, (_, i) => {
    const idx = y * 12 + m - (months - 1 - i)
    const month = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
    let count = 0
    for (const d of unique) if (d.startsWith(month)) count++
    return { month, count }
  })
}

/** Resumen `?h=todos`: every habit at once (the default with two or more habits). */
export const ALL_HABITS = 'todos'

/** Stacked chart rows: one per bucket (week start or month) with each habit's count and the total. */
export function stackRows(
  buckets: string[],
  series: { id: string; counts: number[] }[],
): ({ bucket: string; total: number } & Record<string, number | string>)[] {
  return buckets.map((bucket, i) => {
    const row: { bucket: string; total: number } & Record<string, number | string> = { bucket, total: 0 }
    for (const s of series) {
      const n = s.counts[i] ?? 0
      row[s.id] = n
      row.total += n
    }
    return row
  })
}

/**
 * Resumen "Todos" > Por mes: the last `months` months (oldest first), one stacked row each. Buckets and
 * per-habit counts come from the same month list, so a 12-month (Plus) chart keeps every check-in in its month.
 */
export function monthlyStack(
  habits: { id: string; dates: LocalDate[] }[],
  months: number,
  today: LocalDate,
): ({ bucket: string; total: number } & Record<string, number | string>)[] {
  return stackRows(
    monthlyCounts([], months, today).map((m) => m.month),
    habits.map((h) => ({ id: h.id, counts: monthlyCounts(h.dates, months, today).map((c) => c.count) })),
  )
}

/** Habit ids done on each date, in the order of `habits` (for the all-habits calendar dots). */
export function completionsByDay(habits: { id: string; dates: LocalDate[] }[]): Map<LocalDate, string[]> {
  const map = new Map<LocalDate, string[]>()
  for (const h of habits) {
    for (const d of new Set(h.dates)) {
      const list = map.get(d)
      if (list) list.push(h.id)
      else map.set(d, [h.id])
    }
  }
  return map
}

type ChallengeRow = { id: string; creator_id: string; rival_id: string; status: string }
type DebtRow = { challenge_id: string; debtor_id: string }

/** A finished challenge is won with fewer failures (debts as debtor) than the rival, lost with more. Ties count for neither. */
export function recordFromRows(
  userId: string,
  challenges: ChallengeRow[],
  debts: DebtRow[],
): { won: number; lost: number } {
  let won = 0
  let lost = 0
  for (const c of challenges) {
    if (c.status !== 'finished') continue
    const rivalId = c.creator_id === userId ? c.rival_id : c.creator_id
    const mine = debts.filter((d) => d.challenge_id === c.id && d.debtor_id === userId).length
    const theirs = debts.filter((d) => d.challenge_id === c.id && d.debtor_id === rivalId).length
    if (mine < theirs) won++
    else if (mine > theirs) lost++
  }
  return { won, lost }
}

/** Reads through the caller's session (RLS: challenges and debts are visible to participants). */
export async function challengeRecord(
  userId: string,
  client?: Awaited<ReturnType<typeof import('@/lib/supabase/server').createServerClient>>,
): Promise<{ won: number; lost: number }> {
  const supabase = client ?? (await (await import('@/lib/supabase/server')).createServerClient())
  const { data: challenges } = await supabase
    .from('challenges')
    .select('id,creator_id,rival_id,status')
    .eq('status', 'finished')
    .or(`creator_id.eq.${userId},rival_id.eq.${userId}`)
  const rows = challenges ?? []
  if (rows.length === 0) return { won: 0, lost: 0 }
  const { data: debts } = await supabase
    .from('debts')
    .select('challenge_id,debtor_id')
    .in('challenge_id', rows.map((c) => c.id))
  return recordFromRows(userId, rows, debts ?? [])
}

/** Streak history is read per habit: this many days back, newest first, always under the API row cap. */
export const STREAK_DAYS = 400
export function streakWindow(today: LocalDate): { from: LocalDate; limit: number } {
  return { from: addDays(today, -STREAK_DAYS), limit: STREAK_DAYS + 7 }
}

type HabitFreq = {
  frequency_type: string
  target_per_week: number | null
  /** ISO weekdays of a daily habit (absent = every day) */
  weekdays?: number[] | null
  /** days a streak freeze protected */
  frozen?: LocalDate[]
  /** weekday history */
  schedule?: Schedule
}

/**
 * Longest current and best streak across habits. Daily habits count days, weekly ones weeks;
 * they are ranked by days (a week = 7) and shown in their own unit.
 */
export function profileStreaks(
  habits: (HabitFreq & { dates: LocalDate[] })[],
  today: LocalDate,
): { current: { value: number; unit: 'days' | 'weeks' }; best: { value: number; unit: 'days' | 'weeks' } } {
  type Streak = { value: number; unit: 'days' | 'weeks' }
  // with only weekly habits a zero streak is "0 semanas", never "0 días"
  const zeroUnit = habits.length > 0 && habits.every((h) => h.frequency_type === 'weekly') ? 'weeks' : 'days'
  let current: Streak = { value: 0, unit: zeroUnit }
  let best: Streak = { value: 0, unit: zeroUnit }
  const days = (x: { value: number; unit: 'days' | 'weeks' }) => (x.unit === 'weeks' ? x.value * 7 : x.value)
  for (const h of habits) {
    const s = habitStreaks(frequencyFromRow(h), h.dates, today, h.frozen, h.schedule)
    const c = { value: s.current, unit: s.unit }
    const b = { value: s.best, unit: s.unit }
    if (days(c) > days(current)) current = c
    if (days(b) > days(best)) best = b
  }
  return { current, best }
}
