import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { dueHabitReminders, runHabitReminders } = await import('@/lib/habit-reminders')
const { claimHabitReminders, loadHabitReminderCandidates } = await import('@/lib/habit-reminders-repo')

const cand = (over: Partial<Parameters<typeof dueHabitReminders>[0][number]> = {}) => ({
  userId: 'u1',
  timezone: 'America/Santiago',
  habitId: 'h1',
  habitName: 'Leer',
  reminderTime: '07:30:00',
  ...over,
})

// the 10:30 UTC cron tick = 07:30 in Santiago (UTC-3 in December)
const NOW = new Date('2026-12-10T10:30:00Z')

describe('dueHabitReminders', () => {
  it('fires on the tick at or before the habit local time (see reminder-ticks.test.ts)', () => {
    expect(dueHabitReminders([cand()], NOW)).toEqual([{ userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: '2026-12-10' }])
  })

  it('only its own quarter: 07:44 goes on the 07:30 tick, 07:29 and 07:45 on others', () => {
    expect(dueHabitReminders([cand({ reminderTime: '07:44' })], NOW)).toHaveLength(1)
    expect(dueHabitReminders([cand({ reminderTime: '07:29' })], NOW)).toEqual([])
    expect(dueHabitReminders([cand({ reminderTime: '07:45' })], NOW)).toEqual([])
  })

  it('each habit in its owner timezone', () => {
    // 10:30 UTC is 19:30 in Tokyo
    const due = dueHabitReminders([cand(), cand({ userId: 'u2', habitId: 'h2', timezone: 'Asia/Tokyo', reminderTime: '19:30' })], NOW)
    expect(due.map((d) => d.habitId)).toEqual(['h1', 'h2'])
  })

  it('a 23:55 reminder goes on the 23:45 tick of its own day, never on 00:00', () => {
    expect(dueHabitReminders([cand({ reminderTime: '23:55' })], new Date('2026-12-11T02:45:00Z'))).toEqual([
      { userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: '2026-12-10' },
    ])
    expect(dueHabitReminders([cand({ reminderTime: '23:55' })], new Date('2026-12-11T03:00:00Z'))).toEqual([])
  })
})

describe('runHabitReminders', () => {
  it('claims every due habit, then pushes only the ones this run won', async () => {
    const notify = vi.fn(async (...args: unknown[]) => void args)
    const sent = await runHabitReminders(
      {
        load: async () => [cand(), cand({ habitId: 'h2', habitName: 'Correr' })],
        claim: async (due) => due.filter((d) => d.habitId === 'h2'),
        notify,
      },
      NOW,
    )
    expect(sent).toBe(1)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith('u1', { habit_names: ['Correr'] })
  })

  it('groups the habits of one user due in the same run into one push', async () => {
    const notify = vi.fn(async (...args: unknown[]) => void args)
    const sent = await runHabitReminders(
      {
        load: async () => [cand(), cand({ habitId: 'h2', habitName: 'Agua' }), cand({ userId: 'u2', habitId: 'h3', habitName: 'Correr' })],
        claim: async (due) => due,
        notify,
      },
      NOW,
    )
    expect(sent).toBe(2)
    expect(notify).toHaveBeenCalledWith('u1', { habit_names: ['Leer', 'Agua'] })
    expect(notify).toHaveBeenCalledWith('u2', { habit_names: ['Correr'] })
  })

  it('nothing due: no claim at all', async () => {
    const claim = vi.fn(async () => [])
    expect(await runHabitReminders({ load: async () => [cand({ reminderTime: '12:00' })], claim, notify: vi.fn() }, NOW)).toBe(0)
    expect(claim).not.toHaveBeenCalled()
  })
})

describe('habit reminders repo', () => {
  it('loads every candidate from habit_reminder_candidates, paged by habit', async () => {
    const calls: { fn: string; order?: string }[] = []
    const rows = [{ user_id: 'u1', timezone: 'UTC', habit_id: 'h1', habit_name: 'Leer', reminder_time: '07:30:00' }]
    const db = {
      rpc(fn: string) {
        const call: (typeof calls)[number] = { fn }
        calls.push(call)
        const b = {
          order(col: string) {
            call.order = col
            return b
          },
          range: (from: number) => Promise.resolve({ data: from === 0 ? rows : [], error: null }),
        }
        return b
      },
    }
    expect(await loadHabitReminderCandidates(db as never)).toEqual([
      { userId: 'u1', timezone: 'UTC', habitId: 'h1', habitName: 'Leer', reminderTime: '07:30:00' },
    ])
    expect(calls[0]).toEqual({ fn: 'habit_reminder_candidates', order: 'habit_id' })
  })

  it('claims one notification_log slot per habit and day, and returns what this call won', async () => {
    let upserted: unknown[] = []
    let options: unknown
    const db = {
      from: (table: string) => ({
        upsert: (rows: unknown[], opts: unknown) => {
          expect(table).toBe('notification_log')
          upserted = rows
          options = opts
          return {
            select: async () => ({ data: [{ user_id: 'u1', kind: 'habit_reminder:h2', local_date: '2026-12-10' }], error: null }),
          }
        },
      }),
    }
    const due = [
      { userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: '2026-12-10' },
      { userId: 'u1', habitId: 'h2', habitName: 'Correr', localDate: '2026-12-10' },
    ]
    expect(await claimHabitReminders(db as never, due)).toEqual([due[1]])
    expect(upserted).toEqual([
      { user_id: 'u1', kind: 'habit_reminder:h1', local_date: '2026-12-10' },
      { user_id: 'u1', kind: 'habit_reminder:h2', local_date: '2026-12-10' },
    ])
    expect(options).toEqual({ onConflict: 'user_id,kind,local_date', ignoreDuplicates: true })
  })
})
