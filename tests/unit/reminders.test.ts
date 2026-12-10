import { describe, expect, it } from 'vitest'
import { dueReminderEntries, dueReminders, remindersAfterStreakRisk } from '@/lib/reminders'

const user = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  timezone: 'America/Santiago',
  reminderTime: '20:00',
  pendingToday: true,
  ...over,
})

// Santiago is UTC-3 in November (DST), so the 23:00Z cron tick is 20:00 local.
const at = (hhmmZ: string) => new Date(`2026-11-22T${hhmmZ}:00Z`)

describe('dueReminders', () => {
  it('the 20:00 tick sends a 20:00 reminder', () => {
    expect(dueReminders([user()], at('23:00'))).toEqual(['u1'])
  })
  it('and one up to 20:14, a little early', () => {
    expect(dueReminders([user({ reminderTime: '20:14' })], at('23:00'))).toEqual(['u1'])
  })
  it('never on the next tick (20:15)', () => {
    expect(dueReminders([user()], at('23:15'))).toEqual([])
  })
  it('never on the tick before (19:45)', () => {
    expect(dueReminders([user()], at('22:45'))).toEqual([])
  })
  it('excludes users with nothing pending', () => {
    expect(dueReminders([user({ pendingToday: false })], at('23:00'))).toEqual([])
  })
  it('accepts HH:MM:SS times as stored by postgres', () => {
    expect(dueReminders([user({ reminderTime: '20:00:00' })], at('23:00'))).toEqual(['u1'])
  })
  it('respects each timezone', () => {
    const tokyo = user({ id: 'u2', timezone: 'Asia/Tokyo' }) // 20:00 JST = 11:00Z
    expect(dueReminders([user(), tokyo], at('11:00'))).toEqual(['u2'])
  })
  it('a 23:55 reminder goes on the 23:45 tick, not on 00:00 (see reminder-ticks.test.ts)', () => {
    const late = user({ reminderTime: '23:55' })
    expect(dueReminders([late], new Date('2026-11-23T02:45:00Z'))).toEqual(['u1'])
    expect(dueReminders([late], new Date('2026-11-23T03:00:00Z'))).toEqual([])
  })
})

describe('dueReminderEntries', () => {
  it('stamps the local date of the tick, which is the reminder\'s own day', () => {
    const late = user({ reminderTime: '23:55' })
    expect(dueReminderEntries([late], new Date('2026-11-23T02:45:00Z'))).toEqual([{ id: 'u1', localDate: '2026-11-22' }])
    expect(dueReminderEntries([user()], new Date('2026-11-22T23:00:00Z'))).toEqual([{ id: 'u1', localDate: '2026-11-22' }])
  })
})

describe('remindersAfterStreakRisk', () => {
  const due = [
    { id: 'u1', localDate: '2026-11-22' },
    { id: 'u2', localDate: '2026-11-22' },
  ]
  it("drops the reminder of users whose streak_risk for that same local day is already in the sent log", () => {
    expect(remindersAfterStreakRisk(due, [{ id: 'u1', localDate: '2026-11-22' }])).toEqual([{ id: 'u2', localDate: '2026-11-22' }])
  })
  it('a streak_risk logged for another day does not count', () => {
    expect(remindersAfterStreakRisk(due, [{ id: 'u1', localDate: '2026-11-21' }])).toEqual(due)
  })
  it('keeps everyone when nothing was logged', () => {
    expect(remindersAfterStreakRisk(due, [])).toEqual(due)
  })
})
