import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { HISTORY_DAYS } from '@/lib/today-data'
import { DEBT_USER_CHUNK, debtsInvolving, HISTORY_DAYS as REPO_HISTORY_DAYS } from '@/lib/scheduled-data-repo'

describe('debtsInvolving', () => {
  it('stays well under the URL limit at the maximum chunk of users', () => {
    const ids = Array.from({ length: DEBT_USER_CHUNK }, (_, i) => `${String(i).padStart(8, '0')}-aaaa-bbbb-cccc-dddddddddddd`)
    const filter = debtsInvolving(ids)
    expect(filter.length).toBeLessThan(6 * 1024)
    expect(filter).toContain('debtor_id.in.(')
    expect(filter).toContain('creditor_id.in.(')
  })
})

describe('loadUserHabits: weekdays and streak freezes', () => {
  const habitRows = [
    { id: 'h1', user_id: 'u1', name: 'Gym', visibility: 'friends', archived_at: null, created_at: '2026-01-01T00:00:00Z', frequency_type: 'daily', target_per_week: null, weekdays: [1, 3, 5] },
  ]
  const fakeDb = () => {
    const calls: { rpc: string; args: unknown }[] = []
    const builder = (rows: unknown[]) => {
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'in', 'is', 'eq', 'neq', 'order', 'gte']) b[m] = () => b
      b.range = () => Promise.resolve({ data: rows, error: null })
      b.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res)
      return b
    }
    const db = {
      from: (t: string) =>
        builder(
          t === 'habits'
            ? habitRows
            : t === 'streak_freezes'
              ? [{ habit_id: 'h1', local_date: '2026-12-20' }]
              : t === 'habit_schedules'
                ? [{ habit_id: 'h1', effective_from: '2026-12-15', weekdays: [1, 3, 5] }, { habit_id: 'h1', effective_from: '2026-01-01', weekdays: null }]
                : [],
        ),
      rpc: (name: string, args: unknown) => {
        calls.push({ rpc: name, args })
        if (name === 'checkin_dates') return Promise.resolve({ data: [{ habit_id: 'h1', dates: ['2026-11-18'] }], error: null })
        return Promise.resolve({ data: 0, error: null })
      },
    }
    return { db, calls }
  }
  it('reads the days, applies pending freezes first and attaches them', async () => {
    const { loadUserHabits } = await import('@/lib/scheduled-data-repo')
    const { db, calls } = fakeDb()
    const byUser = await loadUserHabits(db as never, ['u1'], 'streak-risk')
    const h = byUser.get('u1')![0]
    expect(h.frequency).toEqual({ type: 'daily', weekdays: [1, 3, 5] })
    expect(h.frozen).toEqual(['2026-12-20'])
    expect(h.schedule).toEqual([
      { from: '2026-01-01', weekdays: null },
      { from: '2026-12-15', weekdays: [1, 3, 5] },
    ])
    expect(calls[0]).toEqual({ rpc: 'apply_streak_freezes_for', args: { p_users: ['u1'] } })
  })
  it('a failed freeze step never blocks the push (no freezes then)', async () => {
    const { loadUserHabits } = await import('@/lib/scheduled-data-repo')
    const { db } = fakeDb()
    const broken = { ...db, rpc: (n: string, a: unknown) => (n === 'apply_streak_freezes_for' ? Promise.resolve({ data: null, error: { message: 'x' } }) : db.rpc(n, a)) }
    const byUser = await loadUserHabits(broken as never, ['u1'], 'summary')
    expect(byUser.get('u1')![0].dates).toEqual(['2026-11-18'])
  })
})

describe('history window', () => {
  it('matches the one Hoy uses, so streak numbers agree', () => {
    expect(REPO_HISTORY_DAYS).toBe(HISTORY_DAYS)
  })
})
