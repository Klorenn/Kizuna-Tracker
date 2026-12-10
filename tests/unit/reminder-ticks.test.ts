import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { dueReminderEntries, reminderSlot } = await import('@/lib/reminders')
const { dueHabitReminders } = await import('@/lib/habit-reminders')

// The cron ticks at :00/:15/:30/:45 UTC (*/15). A tick at local time t sends reminders whose time is in
// [t, t + 15min): never a previous-day slot, so "pending today" stays true to the day; at most 14 min early.
type Case = { name: string; tz: string; tick: string; time: string; day: string | null }
const cases: Case[] = [
  // Santiago, UTC-3 in December
  { name: '23:45 tick sends 23:45', tz: 'America/Santiago', tick: '2026-12-11T02:45:00Z', time: '23:45', day: '2026-12-10' },
  { name: '23:45 tick sends 23:46', tz: 'America/Santiago', tick: '2026-12-11T02:45:00Z', time: '23:46', day: '2026-12-10' },
  { name: '23:45 tick sends 23:59', tz: 'America/Santiago', tick: '2026-12-11T02:45:00Z', time: '23:59:00', day: '2026-12-10' },
  { name: '23:45 tick leaves 23:44 (sent by 23:30)', tz: 'America/Santiago', tick: '2026-12-11T02:45:00Z', time: '23:44', day: null },
  { name: '23:45 tick never reaches into tomorrow', tz: 'America/Santiago', tick: '2026-12-11T02:45:00Z', time: '00:00', day: null },
  { name: '00:00 tick sends 00:00 of the new day', tz: 'America/Santiago', tick: '2026-12-11T03:00:00Z', time: '00:00', day: '2026-12-11' },
  { name: '00:00 tick sends 00:14', tz: 'America/Santiago', tick: '2026-12-11T03:00:00Z', time: '00:14', day: '2026-12-11' },
  { name: '00:00 tick never resends 23:59', tz: 'America/Santiago', tick: '2026-12-11T03:00:00Z', time: '23:59', day: null },
  { name: '00:00 tick leaves 00:15', tz: 'America/Santiago', tick: '2026-12-11T03:00:00Z', time: '00:15', day: null },
  { name: '20:00 tick sends 20:00 (with streak_risk)', tz: 'America/Santiago', tick: '2026-12-10T23:00:00Z', time: '20:00', day: '2026-12-10' },
  { name: '20:00 tick sends 20:07 early', tz: 'America/Santiago', tick: '2026-12-10T23:00:00Z', time: '20:07', day: '2026-12-10' },
  { name: 'a tick running 2 minutes late still covers its quarter', tz: 'America/Santiago', tick: '2026-12-10T23:02:30Z', time: '20:00', day: '2026-12-10' },
  // India, +05:30
  { name: '+05:30 23:45 tick sends 23:50', tz: 'Asia/Kolkata', tick: '2026-12-10T18:15:00Z', time: '23:50', day: '2026-12-10' },
  { name: '+05:30 00:00 tick sends 00:10', tz: 'Asia/Kolkata', tick: '2026-12-10T18:30:00Z', time: '00:10', day: '2026-12-11' },
  { name: '+05:30 00:00 tick never resends 23:50', tz: 'Asia/Kolkata', tick: '2026-12-10T18:30:00Z', time: '23:50', day: null },
  // Nepal, +05:45
  { name: '+05:45 23:45 tick sends 23:59', tz: 'Asia/Kathmandu', tick: '2026-12-10T18:00:00Z', time: '23:59', day: '2026-12-10' },
  { name: '+05:45 00:00 tick sends 00:05', tz: 'Asia/Kathmandu', tick: '2026-12-10T18:15:00Z', time: '00:05', day: '2026-12-11' },
  // New York DST: 2026-03-08 springs 02:00 -> 03:00, 2026-11-01 falls 02:00 -> 01:00
  { name: 'DST spring: 01:45 EST tick sends 01:50', tz: 'America/New_York', tick: '2026-03-08T06:45:00Z', time: '01:50', day: '2026-03-08' },
  { name: 'DST spring: the first tick after the jump is 03:00 EDT', tz: 'America/New_York', tick: '2026-03-08T07:00:00Z', time: '03:00', day: '2026-03-08' },
  { name: 'DST spring: 20:00 EDT tick sends 20:00', tz: 'America/New_York', tick: '2026-03-09T00:00:00Z', time: '20:00', day: '2026-03-08' },
  { name: 'DST fall: first 01:30 (EDT)', tz: 'America/New_York', tick: '2026-11-01T05:30:00Z', time: '01:30', day: '2026-11-01' },
  { name: 'DST fall: second 01:30 (EST) has the same day, so the per-day dedupe sends once', tz: 'America/New_York', tick: '2026-11-01T06:30:00Z', time: '01:30', day: '2026-11-01' },
]

describe.each(cases)('reminder ticks: $name', ({ tz, tick, time, day }) => {
  const now = new Date(tick)
  it('reminderSlot', () => {
    expect(reminderSlot(tz, time, now)).toBe(day)
  })
  it('daily reminder path', () => {
    const due = dueReminderEntries([{ id: 'u1', timezone: tz, reminderTime: time, pendingToday: true }], now)
    expect(due).toEqual(day ? [{ id: 'u1', localDate: day }] : [])
  })
  it('per-habit reminder path', () => {
    const due = dueHabitReminders([{ userId: 'u1', timezone: tz, habitId: 'h1', habitName: 'Leer', reminderTime: time }], now)
    expect(due).toEqual(day ? [{ userId: 'u1', habitId: 'h1', habitName: 'Leer', localDate: day }] : [])
  })
})

describe('reminderSlot', () => {
  it('an invalid zone never matches', () => {
    expect(reminderSlot('Etc/Unknown', '20:00', new Date('2026-12-10T23:00:00Z'))).toBeNull()
  })
  it('every minute of the day is sent by exactly one tick of the day', () => {
    const ticks = Array.from({ length: 96 }, (_, i) => new Date(Date.UTC(2026, 11, 10, 3, 0) + i * 15 * 60_000)) // Santiago 00:00 .. 23:45
    for (let m = 0; m < 1440; m++) {
      const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      const hits = ticks.map((t) => reminderSlot('America/Santiago', hhmm, t)).filter(Boolean)
      expect(hits, hhmm).toEqual(['2026-12-10'])
    }
  })
})
