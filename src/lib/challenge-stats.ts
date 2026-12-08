import type { LocalDate } from '@/domain/types'
import { activityGrid } from '@/lib/profile-view'
import { profileStreaks } from '@/lib/stats'

export type ChallengeHabitSide = {
  side: 'mine' | 'theirs'
  frequency_type: string
  target_per_week: number | null
  dates: LocalDate[]
}

/**
 * Streaks and the 12-week map of the habits in one challenge.
 * Their side is omitted when their check-ins are not visible.
 */
export function challengeActivity(habits: ChallengeHabitSide[], today: LocalDate, includeTheirs: boolean) {
  const visible = includeTheirs ? habits : habits.filter((h) => h.side === 'mine')
  return {
    mine: profileStreaks(
      visible.filter((h) => h.side === 'mine'),
      today,
    ).current,
    theirs: includeTheirs
      ? profileStreaks(
          visible.filter((h) => h.side === 'theirs'),
          today,
        ).current
      : null,
    grid: activityGrid(visible, today),
    mineGrid: activityGrid(
      visible.filter((h) => h.side === 'mine'),
      today,
    ),
    theirsGrid: includeTheirs
      ? activityGrid(
          visible.filter((h) => h.side === 'theirs'),
          today,
        )
      : null,
  }
}
