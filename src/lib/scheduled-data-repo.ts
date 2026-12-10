import 'server-only'
import { addDays, localDate } from '@/domain/dates'
import { HISTORY_DAYS } from '@/lib/today-data'
import type { SummaryDebt } from '@/domain/weekly-summary'
import { fetchAll } from '@/lib/paginate'
import type { createAdminClient } from '@/lib/supabase/admin'
import type { Frequency } from '@/domain/types'
import { frequencyFromRow, parseSchedule, type Schedule } from '@/domain/weekdays'
import { FREEZE_LAUNCH_DATE } from '@/domain/streak-freeze'

type Db = ReturnType<typeof createAdminClient>

export type UserHabit = {
  id: string
  name: string
  visibility: string
  archivedAt: string | null
  createdAt: string
  frequency: Frequency
  dates: string[]
  /** days a streak freeze protected */
  frozen?: string[]
  /** weekday history (habit_schedules) */
  schedule?: Schedule
}

/** `.in()` lists travel in the URL: keep them short. */
const USER_CHUNK = 100
/** `checkin_dates` refuses more than 500 habit ids and answers one row per habit. */
const HABIT_CHUNK = 500
export { HISTORY_DAYS }
/** The debts filter repeats the id list twice, so its chunk is smaller (URL stays under ~6 KB). */
export const DEBT_USER_CHUNK = 40

/** PostgREST `or` filter: debts where any of these users is debtor or creditor. */
export const debtsInvolving = (ids: string[]): string => `debtor_id.in.(${ids.join(',')}),creditor_id.in.(${ids.join(',')})`

const chunks = <T>(list: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/**
 * Habits and their non-rejected check-in dates for these users. `streak-risk` loads only what the
 * streak push can name (active, daily, not private); `summary` loads every active habit. The habit
 * read is paged in a stable order; the dates come from `checkin_dates`, one row per habit.
 */
export async function loadUserHabits(db: Db, userIds: string[], scope: 'streak-risk' | 'summary'): Promise<Map<string, UserHabit[]>> {
  const byUser = new Map<string, UserHabit[]>(userIds.map((id) => [id, []]))
  const owner = new Map<string, UserHabit>()
  for (const ids of chunks(userIds, USER_CHUNK)) {
    // spend pending streak freezes before any streak is counted (idempotent; a failure only means
    // the push counts without the newest freeze, never a skipped push)
    await Promise.resolve(db.rpc('apply_streak_freezes_for', { p_users: ids })).catch(() => null)
    const rows = await fetchAll((from, to) => {
      let q = db
        .from('habits')
        .select('id,user_id,name,visibility,archived_at,created_at,frequency_type,target_per_week,weekdays')
        .in('user_id', ids)
        .is('archived_at', null)
      if (scope === 'streak-risk') q = q.eq('frequency_type', 'daily').neq('visibility', 'private')
      return q.order('id').range(from, to)
    })
    for (const r of rows) {
      const h: UserHabit = {
        id: r.id,
        name: r.name,
        visibility: r.visibility,
        archivedAt: r.archived_at,
        createdAt: r.created_at,
        frequency: frequencyFromRow(r),
        dates: [],
        frozen: [],
      }
      owner.set(r.id, h)
      byUser.get(r.user_id)?.push(h)
    }
  }
  const from = addDays(localDate(new Date(), 'UTC'), -HISTORY_DAYS)
  for (const habitIds of chunks([...owner.keys()], HABIT_CHUNK)) {
    const { data, error } = await db.rpc('checkin_dates', { p_habit_ids: habitIds, p_from: from })
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const h = owner.get(row.habit_id)
      if (h) h.dates = row.dates
    }
    const freezes = await fetchAll((a, b) =>
      db.from('streak_freezes').select('habit_id,local_date').in('habit_id', habitIds).gte('local_date', from).order('local_date').order('id').range(a, b),
    ).catch(() => [] as { habit_id: string; local_date: string }[])
    for (const f of freezes) if (f.local_date >= FREEZE_LAUNCH_DATE) owner.get(f.habit_id)?.frozen?.push(f.local_date)
    // weekday history: past days are judged by the days in force then (a failed read = current days)
    const schedules = await fetchAll((a, b) =>
      db.from('habit_schedules').select('habit_id,effective_from,weekdays').in('habit_id', habitIds).order('habit_id').order('effective_from').range(a, b),
    ).catch(() => [] as { habit_id: string; effective_from: string; weekdays: number[] | null }[])
    const grouped = new Map<string, { from: string; weekdays: number[] | null }[]>()
    for (const r of schedules) {
      const list = grouped.get(r.habit_id) ?? []
      list.push({ from: r.effective_from, weekdays: r.weekdays })
      grouped.set(r.habit_id, list)
    }
    for (const [id, rows] of grouped) {
      const h = owner.get(id)
      if (h) h.schedule = parseSchedule(rows)
    }
  }
  return byUser
}

/**
 * Debts that matter to the weekly summary for these users: every unpaid one (the balance) and
 * every one created in the last 9 days (the challenges settled this local week; 9 covers any
 * UTC offset). Paged in a stable order.
 */
export async function loadUserDebts(db: Db, userIds: string[], now: Date): Promise<Map<string, SummaryDebt[]>> {
  const out = new Map<string, SummaryDebt[]>(userIds.map((id) => [id, []]))
  const since = new Date(now.getTime() - 9 * 86_400_000).toISOString()
  for (const ids of chunks(userIds, DEBT_USER_CHUNK)) {
    const involved = debtsInvolving(ids)
    const [unpaid, recent] = await Promise.all([
      fetchAll((from, to) =>
        db.from('debts').select('id,challenge_id,period_start,debtor_id,creditor_id,amount,paid_at,created_at').is('paid_at', null).or(involved).order('id').range(from, to),
      ),
      fetchAll((from, to) =>
        db.from('debts').select('id,challenge_id,period_start,debtor_id,creditor_id,amount,paid_at,created_at').gte('created_at', since).or(involved).order('id').range(from, to),
      ),
    ])
    const seen = new Set<string>()
    for (const d of [...unpaid, ...recent]) {
      if (seen.has(d.id)) continue
      seen.add(d.id)
      const debt: SummaryDebt = { challengeId: d.challenge_id, periodStart: d.period_start, debtorId: d.debtor_id, creditorId: d.creditor_id, amount: d.amount, paidAt: d.paid_at, createdAt: d.created_at }
      for (const uid of new Set([d.debtor_id, d.creditor_id])) out.get(uid)?.push(debt)
    }
  }
  return out
}
