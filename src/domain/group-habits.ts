import type { QuantityUnit } from '@/domain/quantity'
import { toHabitColor } from '@/domain/habit-colors'
import type { HabitDraft, IconKey } from '@/domain/presets'
import { GROUP_LIMITS, type GroupReto, type GroupSummary } from '@/lib/groups-contract'

/** Whether the person may start another group: fewer than the per-person limit of live groups. */
export function canCreateGroup(groups: readonly GroupSummary[]): boolean {
  return groups.filter((g) => !g.archived).length < GROUP_LIMITS.groupsPerPerson
}

function habitIdsOf(g: GroupSummary): string[] {
  if (g.myHabitIds.length > 0) return g.myHabitIds
  return g.myHabitId !== null ? [g.myHabitId] : []
}

/** The habits the person has linked to a live group (an archived group no longer holds its habit). */
export function linkedHabitIds(groups: readonly GroupSummary[]): Set<string> {
  const ids = new Set<string>()
  for (const g of groups) {
    if (g.archived) continue
    for (const id of habitIdsOf(g)) ids.add(id)
  }
  return ids
}

/** Habit id to the group it belongs to, for the chip on the Hoy row. Live groups only. */
export function groupChipsByHabit(groups: readonly GroupSummary[]): Map<string, { name: string; color: string }> {
  const chips = new Map<string, { name: string; color: string }>()
  for (const g of groups) {
    if (g.archived) continue
    for (const id of habitIdsOf(g)) chips.set(id, { name: g.name, color: g.color })
  }
  return chips
}

export type GroupHabitCandidate = {
  id: string
  name: string
  visibility: string
  requires_photo: boolean
  log_type: string
  archived_at: string | null
  quantity_unit?: string | null
  quantity_target?: number | string | null
}

export type EligibleGroupHabitOpts =
  | { requiresPhoto?: boolean }
  | { kind: 'marca'; requiresPhoto?: boolean }
  | { kind: 'cantidad'; unit: QuantityUnit; target?: number }

function habitTarget(h: GroupHabitCandidate): number | null {
  if (h.quantity_target === undefined || h.quantity_target === null || h.quantity_target === '') return null
  const n = Number(h.quantity_target)
  return Number.isFinite(n) ? n : null
}

/**
 * The habits that can go into a group: the database's rule, minus "owned by the caller" (the read
 * is already the caller's own). Not archived, not private, and not already linked to another live
 * group. Today's call `{ requiresPhoto }` is a marca reto: not a quantity habit, photo proof when
 * asked. A cantidad reto keeps quantity habits of the same unit. When both daily targets are known,
 * the habit target must not sit below the reto target.
 */
export function eligibleGroupHabits(
  habits: readonly GroupHabitCandidate[],
  linked: ReadonlySet<string>,
  opts: EligibleGroupHabitOpts = {},
): { id: string; name: string }[] {
  if ('kind' in opts && opts.kind === 'cantidad') {
    return habits
      .filter((h) => {
        if (h.archived_at !== null || h.visibility === 'private' || h.log_type !== 'quantity') return false
        if (h.quantity_unit !== opts.unit || linked.has(h.id)) return false
        if (opts.target === undefined) return true
        const target = habitTarget(h)
        return target === null || target >= opts.target
      })
      .map((h) => ({ id: h.id, name: h.name }))
  }
  const requiresPhoto = opts.requiresPhoto
  return habits
    .filter(
      (h) =>
        h.archived_at === null &&
        h.visibility !== 'private' &&
        h.log_type !== 'quantity' &&
        (!requiresPhoto || h.requires_photo) &&
        !linked.has(h.id),
    )
    .map((h) => ({ id: h.id, name: h.name }))
}

/** The habit "Crear «<reto>»" makes. Marca keeps today's draft; cantidad is a daily quantity habit. */
export function habitDraftFromReto(reto: GroupReto, color: string): HabitDraft {
  if (reto.kind === 'cantidad') {
    return {
      name: reto.name,
      icon: reto.icon as IconKey,
      frequency: { type: 'daily' },
      requiresPhoto: false,
      items: [],
      visibility: 'friends',
      preset: null,
      color: toHabitColor(color),
      logType: 'quantity',
      quantity: reto.quantity,
    }
  }
  return {
    name: reto.name,
    icon: reto.icon as IconKey,
    frequency: reto.targetPerWeek === 7 ? { type: 'daily' } : { type: 'weekly', target: reto.targetPerWeek },
    requiresPhoto: reto.requiresPhoto,
    items: [],
    visibility: 'friends',
    preset: null,
    color: toHabitColor(color),
    logType: 'none',
    quantity: null,
  }
}

export function eligibleOptsForReto(reto: GroupReto): EligibleGroupHabitOpts {
  if (reto.kind === 'cantidad') return { kind: 'cantidad', unit: reto.quantity.unit, target: reto.quantity.target }
  return { kind: 'marca', requiresPhoto: reto.requiresPhoto }
}
