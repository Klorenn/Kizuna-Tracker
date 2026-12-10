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
import { freezesLeftCopy, parseFreezeClaim } from '@/domain/streak-freeze'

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
        { habit_id: 'a', local_date: '2026-11-02' },
        { habit_id: 'a', local_date: '2026-11-09' },
        { habit_id: 'b', local_date: '2026-11-09' },
      ],
    })
    expect(c).not.toBeNull()
    expect(c!.left).toBe(2)
    expect(c!.allowance).toBe(3)
    expect(c!.byHabit.get('a')).toEqual(['2026-11-02', '2026-11-09'])
    expect(c!.byHabit.get('b')).toEqual(['2026-11-09'])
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
