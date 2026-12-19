import type { GroupRetoKind } from '@/lib/groups-contract'

/** A cantidad day is done when today's total has reached the daily target. */
export function cantidadDayDone(total: number, target: number): boolean {
  return total >= target
}

/**
 * A counted member is al día when every linked reto has reached its target:
 * marca this week, cantidad today. Unlinked retos are skipped.
 */
export function memberAlDia(
  rows: { kind: GroupRetoKind; done: number; target: number; linked: boolean }[],
): boolean {
  for (const row of rows) {
    if (!row.linked) continue
    if (row.kind === 'cantidad') {
      if (!cantidadDayDone(row.done, row.target)) return false
    } else if (row.done < row.target) {
      return false
    }
  }
  return true
}
