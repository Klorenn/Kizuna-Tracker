import { describe, expect, test } from 'vitest'
import { bestStreak, dailyStreak } from '@/domain/streaks'
import {
  frequencyFromRow,
  isScheduled,
  isoWeekday,
  normalizeWeekdays,
  scheduledOn,
  weekdaysLabel,
  weekdaysForDb,
} from '@/domain/weekdays'
import type { Weekday } from '@/domain/types'
import { FREEZE_LAUNCH_DATE, freezesLeftCopy, parseFreezeClaim, parseStreakExtras } from '@/domain/streak-freeze'
import { weekdaysOn, type Schedule } from '@/domain/weekdays'

// 2026-11-23 is a Monday
describe('weekdays', () => {
  test('ISO weekday of a local date', () => {
    expect(isoWeekday('2026-11-23')).toBe(1)
    expect(isoWeekday('2026-11-29')).toBe(7)
  })
  test('no weekdays: every day is due', () => {
    expect(isScheduled(null, '2026-11-24')).toBe(true)
    expect(isScheduled(undefined, '2026-11-24')).toBe(true)
  })
  test('only the listed days are due', () => {
    expect(isScheduled([1, 3, 5], '2026-11-23')).toBe(true)
    expect(isScheduled([1, 3, 5], '2026-11-24')).toBe(false)
  })
  test('scheduledOn reads the frequency: weekly habits are always "due" (their target is weekly)', () => {
    expect(scheduledOn({ type: 'daily', weekdays: [2] }, '2026-11-23')).toBe(false)
    expect(scheduledOn({ type: 'weekly', target: 3 }, '2026-11-23')).toBe(true)
    expect(scheduledOn({ type: 'daily' }, '2026-11-23')).toBe(true)
  })
  test('normalize: unique, sorted, only 1..7', () => {
    expect(normalizeWeekdays([5, 1, 3, 1, 9, 0, 2.5])).toEqual([1, 3, 5])
  })
  test('for the database: all seven days is plain daily (null)', () => {
    expect(weekdaysForDb({ type: 'daily', weekdays: [1, 2, 3, 4, 5, 6, 7] })).toBeNull()
    expect(weekdaysForDb({ type: 'daily', weekdays: [3, 1] })).toEqual([1, 3])
    expect(weekdaysForDb({ type: 'daily' })).toBeNull()
    expect(weekdaysForDb({ type: 'weekly', target: 2 })).toBeNull()
  })
  test('label', () => {
    expect(weekdaysLabel([1, 3, 5])).toBe('L · X · V')
    expect(weekdaysLabel([1, 2, 3, 4, 5])).toBe('Lunes a viernes')
    expect(weekdaysLabel([6, 7])).toBe('Fines de semana')
  })
  test('frequency from a row: missing column (old rows) is plain daily', () => {
    expect(frequencyFromRow({ frequency_type: 'daily', target_per_week: null })).toEqual({ type: 'daily' })
    expect(frequencyFromRow({ frequency_type: 'daily', target_per_week: null, weekdays: [5, 1] })).toEqual({
      type: 'daily',
      weekdays: [1, 5],
    })
    expect(frequencyFromRow({ frequency_type: 'weekly', target_per_week: 4, weekdays: null })).toEqual({ type: 'weekly', target: 4 })
  })
})

describe('streak with weekdays and freezes', () => {
  // Mon/Wed/Fri habit; done Mon 16, Wed 18, Fri 20, Mon 23; today Tue 24 (rest day)
  const lmv: Weekday[] = [1, 3, 5]
  test('rest days neither count nor break', () => {
    expect(dailyStreak(['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-23'], '2026-11-24', { weekdays: lmv })).toBe(4)
  })
  test('a check-in on a rest day is a bonus: no harm, no extra count', () => {
    expect(
      dailyStreak(['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-22', '2026-11-23'], '2026-11-24', { weekdays: lmv }),
    ).toBe(4)
  })
  test('a missed scheduled day breaks it', () => {
    expect(dailyStreak(['2026-11-16', '2026-11-20', '2026-11-23'], '2026-11-24', { weekdays: lmv })).toBe(2)
  })
  test('today scheduled and pending does not break it', () => {
    expect(dailyStreak(['2026-11-18', '2026-11-20', '2026-11-23'], '2026-11-25', { weekdays: lmv })).toBe(3)
  })
  test('a frozen day keeps the run without counting', () => {
    expect(dailyStreak(['2026-11-20', '2026-11-21', '2026-11-23'], '2026-11-24', { frozen: ['2026-11-22'] })).toBe(3)
  })
  test('frozen yesterday keeps the streak alive on Hoy', () => {
    expect(dailyStreak(['2026-11-20', '2026-11-21', '2026-11-22'], '2026-11-24', { frozen: ['2026-11-23'] })).toBe(3)
  })
  test('without options it behaves as before', () => {
    expect(dailyStreak(['2026-11-19', '2026-11-20'], '2026-11-22')).toBe(0)
  })
  test('best streak honours rest days and freezes', () => {
    const dates = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-25', '2026-11-27']
    expect(bestStreak(dates, { type: 'daily', weekdays: lmv })).toBe(3)
    expect(bestStreak(dates, { type: 'daily', weekdays: lmv }, ['2026-11-23'])).toBe(5)
    expect(bestStreak(['2026-11-01', '2026-11-03'], { type: 'daily' }, ['2026-11-02'])).toBe(2)
  })
})

describe('streak freeze', () => {
  test('parse the claim', () => {
    const c = parseFreezeClaim({
      allowance: 3,
      used: 1,
      freezes: [
        { habit_id: 'a', local_date: '2026-12-19' },
        { habit_id: 'a', local_date: '2026-12-12' },
        { habit_id: 'b', local_date: '2026-12-19' },
      ],
      schedules: [
        { habit_id: 'a', from: '2026-12-15', weekdays: [1, 3] },
        { habit_id: 'a', from: '2026-11-01', weekdays: null },
      ],
    })
    expect(c).not.toBeNull()
    expect(c!.left).toBe(2)
    expect(c!.allowance).toBe(3)
    expect(c!.byHabit.get('a')).toEqual(['2026-12-12', '2026-12-19'])
    expect(c!.byHabit.get('b')).toEqual(['2026-12-19'])
    expect(c!.schedules.get('a')).toEqual([
      { from: '2026-11-01', weekdays: null },
      { from: '2026-12-15', weekdays: [1, 3] },
    ])
  })
  test('a bad answer is null, never a crash', () => {
    expect(parseFreezeClaim(null)).toBeNull()
    expect(parseFreezeClaim({ allowance: 'x' })).toBeNull()
    expect(parseFreezeClaim({ allowance: 1, used: 0, freezes: [{ habit_id: 1 }] })?.byHabit.size).toBe(0)
  })
  test('left never goes below zero', () => {
    expect(parseFreezeClaim({ allowance: 1, used: 2, freezes: [] })!.left).toBe(0)
  })
  test('copy', () => {
    expect(freezesLeftCopy(1)).toBe('Te queda 1 protector este mes')
    expect(freezesLeftCopy(3)).toBe('Te quedan 3 protectores este mes')
    expect(freezesLeftCopy(0)).toBe('No te quedan protectores este mes')
  })
})

describe('schedule history', () => {
  // every day until Fri 2026-11-20; from Sat 21 only Mon/Wed/Fri
  const schedule: Schedule = [
    { from: '2026-11-01', weekdays: null },
    { from: '2026-11-21', weekdays: [1, 3, 5] },
  ]
  test('the days in force on a date', () => {
    expect(weekdaysOn(schedule, '2026-11-20')).toBeNull()
    expect(weekdaysOn(schedule, '2026-11-23')).toEqual([1, 3, 5])
    expect(weekdaysOn(schedule, '2026-10-01')).toBeNull() // before the first: the first one
    expect(weekdaysOn([], '2026-11-23')).toBeUndefined()
  })
  test('a change never rewrites the past: a missed Thursday under the old days still breaks', () => {
    // done Mon 16, Tue 17, Wed 18, (Thu 19 missed), Fri 20, Mon 23; today Tue 24
    const dates = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-20', '2026-11-23']
    expect(dailyStreak(dates, '2026-11-24', { schedule })).toBe(2)
    // with only today's days applied to the past, the miss would vanish (the cheat)
    expect(dailyStreak(dates, '2026-11-24', { weekdays: [1, 3, 5] })).toBe(4)
    expect(bestStreak(dates, { type: 'daily', weekdays: [1, 3, 5] }, [], schedule)).toBe(3)
  })
})

describe('launch floor and shared extras', () => {
  test('no frozen day before the launch is ever trusted', () => {
    expect(FREEZE_LAUNCH_DATE).toBe('2026-12-10')
    const c = parseFreezeClaim({ allowance: 1, used: 0, freezes: [{ habit_id: 'a', local_date: '2026-12-09' }] })
    expect(c!.byHabit.size).toBe(0)
  })
  test('extras rows (habit_streak_extras / public profile) parse into maps', () => {
    const e = parseStreakExtras([
      { habit_id: 'a', frozen: ['2026-12-12', '2026-12-01'], schedules: [{ from: '2026-11-01', weekdays: [6, 7] }] },
      { habit_id: 7, frozen: 'x' },
    ])
    expect(e.frozen.get('a')).toEqual(['2026-12-12'])
    expect(e.schedules.get('a')).toEqual([{ from: '2026-11-01', weekdays: [6, 7] }])
    expect(e.frozen.size).toBe(1)
    expect(parseStreakExtras(null).frozen.size).toBe(0)
  })
})
