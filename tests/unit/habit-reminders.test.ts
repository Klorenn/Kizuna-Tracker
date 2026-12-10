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

// 2026-12-10 10:35 UTC = 07:35 in Santiago (UTC-3 in December)
const NOW = new Date('2026-12-10T10:35:00Z')

describe('dueHabitReminders', () => {
  it('fires within the 15-minute cron window after the habit local time', () => {
    expect(dueHabitReminders([cand()], NOW)).toEqual([{ userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: '2026-12-10' }])
  })

  it('not before its time, not after the window', () => {
    expect(dueHabitReminders([cand({ reminderTime: '07:40' })], NOW)).toEqual([])
    expect(dueHabitReminders([cand({ reminderTime: '07:20' })], NOW)).toEqual([])
  })

  it('each habit in its owner timezone', () => {
    // 10:35 UTC is 19:35 in Tokyo
    const due = dueHabitReminders([cand(), cand({ userId: 'u2', habitId: 'h2', timezone: 'Asia/Tokyo', reminderTime: '19:30' })], NOW)
    expect(due.map((d) => d.habitId)).toEqual(['h1', 'h2'])
  })

  it('a 23:55 reminder is skipped at 00:05: "pending" was computed for the new day, not the 10th', () => {
    expect(dueHabitReminders([cand({ reminderTime: '23:55' })], new Date('2026-12-11T03:05:00Z'))).toEqual([])
    expect(dueHabitReminders([cand({ reminderTime: '23:55' })], new Date('2026-12-11T02:58:00Z'))).toEqual([
      { userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: '2026-12-10' },
    ])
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
