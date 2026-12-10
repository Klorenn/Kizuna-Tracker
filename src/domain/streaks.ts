import { addDays, weekStart } from './dates'
import type { Frequency, LocalDate } from './types'
import { isDueOn, type Schedule } from './weekdays'

export type DailyStreakOptions = {
  /** ISO weekdays the habit is due; absent = every day. Rest days neither count nor break. */
  weekdays?: readonly number[] | null
  /** Days a streak freeze protected: they keep the run without counting. */
  frozen?: readonly LocalDate[]
  /** Weekday history: each day is judged by the days in force then (overrides `weekdays`). */
  schedule?: Schedule
}


/**
 * Consecutive due days done, up to today. Today pending does not break it (it can still be done);
 * a check-in on a rest day is a bonus (no harm, no count); a frozen day keeps the run.
 */
export function dailyStreak(dates: LocalDate[], today: LocalDate, opts: DailyStreakOptions = {}): number {
  const done = new Set(dates)
  const frozen = new Set(opts.frozen ?? [])
  const due = (d: LocalDate) => isDueOn(d, opts.weekdays, opts.schedule)
  let count = due(today) && done.has(today) ? 1 : 0
  let earliest = today
  for (const d of done) if (d < earliest) earliest = d
  for (const d of frozen) if (d < earliest) earliest = d
  for (let cursor = addDays(today, -1); cursor >= earliest; cursor = addDays(cursor, -1)) {
    if (!due(cursor)) continue
    if (done.has(cursor)) count++
    else if (!frozen.has(cursor)) break
  }
  return count
}

function weekCounts(dates: LocalDate[]): Map<LocalDate, number> {
  const counts = new Map<LocalDate, number>()
  for (const d of new Set(dates)) {
    const w = weekStart(d)
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  return counts
}

export function weeklyStreak(dates: LocalDate[], target: number, today: LocalDate): number {
  if (target <= 0) return 0
  const counts = weekCounts(dates)
  let cursor = weekStart(today)
  if ((counts.get(cursor) ?? 0) < target) cursor = addDays(cursor, -7)
  let count = 0
  while ((counts.get(cursor) ?? 0) >= target) {
    count++
    cursor = addDays(cursor, -7)
  }
  return count
}

/** `frozen`: daily only, days a streak freeze protected. */
export function bestStreak(
  dates: LocalDate[],
  frequency: Frequency,
  frozen: readonly LocalDate[] = [],
  schedule?: Schedule,
): number {
  if (frequency.type === 'daily') {
    const done = new Set(dates)
    if (done.size === 0) return 0
    const kept = new Set(frozen)
    const sorted = [...done].sort()
    let best = 0
    let run = 0
    for (let d = sorted[0]; d <= sorted[sorted.length - 1]; d = addDays(d, 1)) {
      if (!isDueOn(d, frequency.weekdays, schedule)) continue
      if (done.has(d)) run++
      else if (!kept.has(d)) run = 0
      best = Math.max(best, run)
    }
    return best
  }
  const counts = weekCounts(dates)
  const weeks = [...counts.keys()].filter((w) => (counts.get(w) ?? 0) >= frequency.target).sort()
  let best = 0
  let run = 0
  let prev: LocalDate | null = null
  for (const w of weeks) {
    run = prev !== null && addDays(prev, 7) === w ? run + 1 : 1
    best = Math.max(best, run)
    prev = w
  }
  return best
}

/**
 * Current and best streak of one habit in its own unit (daily: days, rest days and frozen days
 * kept; weekly: weeks).
 */
export function habitStreaks(
  frequency: Frequency,
  dates: LocalDate[],
  today: LocalDate,
  frozen: readonly LocalDate[] = [],
  schedule?: Schedule,
): { current: number; best: number; unit: 'days' | 'weeks' } {
  if (frequency.type === 'weekly') {
    return { current: weeklyStreak(dates, frequency.target, today), best: bestStreak(dates, frequency), unit: 'weeks' }
  }
  return {
    current: dailyStreak(dates, today, { weekdays: frequency.weekdays, frozen, schedule }),
    best: bestStreak(dates, frequency, frozen, schedule),
    unit: 'days',
  }
}
