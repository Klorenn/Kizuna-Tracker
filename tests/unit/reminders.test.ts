import { describe, expect, it } from 'vitest'
import { dueReminderEntries, dueReminders, remindersAfterStreakRisk } from '@/lib/reminders'

const user = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  timezone: 'America/Santiago',
  reminderTime: '20:00',
  pendingToday: true,
  ...over,
})

// Santiago is UTC-3 in November (DST), so 20:07 local = 23:07Z.
const at = (hhmmZ: string) => new Date(`2026-11-22T${hhmmZ}:00Z`)

describe('dueReminders', () => {
  it('includes a user whose reminder time passed within the window (20:07 local)', () => {
    expect(dueReminders([user()], at('23:07'))).toEqual(['u1'])
  })
  it('includes exactly at the reminder time', () => {
    expect(dueReminders([user()], at('23:00'))).toEqual(['u1'])
  })
  it('excludes after the window (20:16 local)', () => {
    expect(dueReminders([user()], at('23:16'))).toEqual([])
  })
  it('excludes before the reminder time', () => {
    expect(dueReminders([user()], at('22:59'))).toEqual([])
  })
  it('excludes users with nothing pending', () => {
    expect(dueReminders([user({ pendingToday: false })], at('23:07'))).toEqual([])
  })
  it('accepts HH:MM:SS times as stored by postgres', () => {
    expect(dueReminders([user({ reminderTime: '20:00:00' })], at('23:07'))).toEqual(['u1'])
  })
  it('respects each timezone', () => {
    const tokyo = user({ id: 'u2', timezone: 'Asia/Tokyo' }) // 20:07 JST = 11:07Z
    expect(dueReminders([user(), tokyo], at('11:07'))).toEqual(['u2'])
  })
  it('skips a slot of the previous day once past local midnight (pending is computed for the new day)', () => {
    const late = user({ reminderTime: '23:55' })
    // 00:05 Santiago on the 23rd = 03:05Z: the 23:55 slot belonged to the 22nd
    expect(dueReminders([late], new Date('2026-11-23T03:05:00Z'))).toEqual([])
    // still fires before midnight: 23:58 Santiago = 02:58Z
    expect(dueReminders([late], new Date('2026-11-23T02:58:00Z'))).toEqual(['u1'])
  })
})

describe('dueReminderEntries', () => {
  it('stamps the local date the reminder belongs to, and never one from before midnight', () => {
    const late = user({ reminderTime: '23:55' })
    expect(dueReminderEntries([late], new Date('2026-11-23T03:05:00Z'))).toEqual([])
    expect(dueReminderEntries([late], new Date('2026-11-23T02:58:00Z'))).toEqual([{ id: 'u1', localDate: '2026-11-22' }])
    expect(dueReminderEntries([user()], new Date('2026-11-22T23:07:00Z'))).toEqual([{ id: 'u1', localDate: '2026-11-22' }])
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
