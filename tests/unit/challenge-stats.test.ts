import { describe, expect, test } from 'vitest'
import { challengeActivity } from '@/lib/challenge-stats'

const TODAY = '2026-12-07'

describe('challengeActivity', () => {
  const habits = [
    { side: 'mine' as const, frequency_type: 'daily', target_per_week: null, dates: ['2026-12-07', '2026-12-06'] },
    { side: 'theirs' as const, frequency_type: 'daily', target_per_week: null, dates: ['2026-12-07'] },
  ]

  test('each side keeps its own streak, and the map counts both', () => {
    const stats = challengeActivity(habits, TODAY, true)
    expect(stats.mine).toEqual({ value: 2, unit: 'days' })
    expect(stats.theirs).toEqual({ value: 1, unit: 'days' })
    expect(stats.grid.total).toBe(3)
    expect(stats.grid.activeDays).toBe(2)
    expect(stats.mineGrid.total).toBe(2)
    expect(stats.theirsGrid?.total).toBe(1)
  })

  test('hidden rival check-ins do not become a zero streak', () => {
    const stats = challengeActivity(habits, TODAY, false)
    expect(stats.mine.value).toBe(2)
    expect(stats.theirs).toBeNull()
    expect(stats.grid.total).toBe(2)
    expect(stats.theirsGrid).toBeNull()
  })
})
