import { describe, expect, it } from 'vitest'
import { eligibleGroupHabits, groupChipsByHabit, habitDraftFromReto, linkedHabitIds } from '@/domain/group-habits'
import type { GroupSummary } from '@/lib/groups-contract'

const group = (over: Partial<GroupSummary>): GroupSummary => ({
  id: 'g1',
  name: 'Corremos',
  icon: 'target',
  color: 'blue',
  role: 'member',
  memberCount: 3,
  commitment: { name: 'Correr', icon: 'target', targetPerWeek: 3, requiresPhoto: false },
  myHabitId: 'h1',
  myHabitIds: ['h1'],
  myDone: 0,
  myCounts: true,
  compliedCount: 0,
  countedCount: 3,
  streak: 0,
  archived: false,
  retos: [],
  alDiaCount: 0,
  ...over,
})

describe('linkedHabitIds', () => {
  it('collects the habit of every live group', () => {
    const ids = linkedHabitIds([
      group({ myHabitId: 'a', myHabitIds: ['a'] }),
      group({ id: 'g2', myHabitId: 'b', myHabitIds: ['b'] }),
    ])
    expect([...ids].sort()).toEqual(['a', 'b'])
  })
  it('ignores archived groups and groups without a linked habit', () => {
    const ids = linkedHabitIds([
      group({ myHabitId: 'a', myHabitIds: ['a'], archived: true }),
      group({ id: 'g2', myHabitId: null, myHabitIds: [] }),
    ])
    expect(ids.size).toBe(0)
  })
})

describe('groupChipsByHabit', () => {
  it('maps a linked habit to its group name and colour', () => {
    expect(groupChipsByHabit([group({ myHabitId: 'a', myHabitIds: ['a'], name: 'Corremos', color: 'teal' })])).toEqual(
      new Map([['a', { name: 'Corremos', color: 'teal' }]]),
    )
  })
  it('skips archived groups and null habits', () => {
    expect(
      groupChipsByHabit([group({ archived: true }), group({ id: 'g2', myHabitId: null, myHabitIds: [] })]).size,
    ).toBe(0)
  })
  it('no groups, no chips', () => expect(groupChipsByHabit([]).size).toBe(0))
  it('maps every myHabitIds entry to the group chip', () => {
    expect(
      groupChipsByHabit([group({ myHabitId: 'h1', myHabitIds: ['h1', 'h2'], name: 'Corremos', color: 'teal' })]),
    ).toEqual(
      new Map([
        ['h1', { name: 'Corremos', color: 'teal' }],
        ['h2', { name: 'Corremos', color: 'teal' }],
      ]),
    )
  })
})

describe('linkedHabitIds: every linked habit', () => {
  it('collects every myHabitIds entry of a live group', () => {
    const ids = linkedHabitIds([group({ myHabitId: 'h1', myHabitIds: ['h1', 'h2'] })])
    expect([...ids].sort()).toEqual(['h1', 'h2'])
  })
})

describe('eligibleGroupHabits', () => {
  const h = (over: Record<string, unknown> = {}) => ({
    id: 'h',
    name: 'Leer',
    visibility: 'friends',
    requires_photo: false,
    log_type: 'none',
    archived_at: null,
    ...over,
  })
  const none = new Set<string>()
  it('keeps a plain own habit, as { id, name }', () => {
    expect(eligibleGroupHabits([h({ id: 'a', name: 'Correr' })], none)).toEqual([{ id: 'a', name: 'Correr' }])
  })
  it('drops private, quantity, archived and linked habits', () => {
    const rows = [
      h({ id: 'private', visibility: 'private' }),
      h({ id: 'qty', log_type: 'quantity' }),
      h({ id: 'old', archived_at: '2026-01-01T00:00:00Z' }),
      h({ id: 'linked' }),
      h({ id: 'ok' }),
    ]
    expect(eligibleGroupHabits(rows, new Set(['linked'])).map((x) => x.id)).toEqual(['ok'])
  })
  it('keeps public and friends habits; other log types stay', () => {
    const rows = [h({ id: 'a', visibility: 'public' }), h({ id: 'b', log_type: 'reading' })]
    expect(eligibleGroupHabits(rows, none).map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('when the group asks for a photo, only habits with photo proof', () => {
    const rows = [h({ id: 'a', requires_photo: true }), h({ id: 'b' })]
    expect(eligibleGroupHabits(rows, none, { requiresPhoto: true }).map((x) => x.id)).toEqual(['a'])
    expect(eligibleGroupHabits(rows, none, { requiresPhoto: false }).map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('marca opts keep the same photo rule as today', () => {
    const rows = [h({ id: 'a', requires_photo: true }), h({ id: 'b' }), h({ id: 'qty', log_type: 'quantity' })]
    expect(eligibleGroupHabits(rows, none, { kind: 'marca', requiresPhoto: true }).map((x) => x.id)).toEqual(['a'])
    expect(eligibleGroupHabits(rows, none, { kind: 'marca' }).map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('cantidad opts keep quantity habits of the same unit', () => {
    const rows = [
      h({ id: 'flex', log_type: 'quantity', quantity_unit: 'times' }),
      h({ id: 'water', log_type: 'quantity', quantity_unit: 'ml' }),
      h({ id: 'plain' }),
      h({ id: 'private', log_type: 'quantity', quantity_unit: 'times', visibility: 'private' }),
      h({ id: 'linked', log_type: 'quantity', quantity_unit: 'times' }),
    ]
    expect(eligibleGroupHabits(rows, new Set(['linked']), { kind: 'cantidad', unit: 'times' }).map((x) => x.id)).toEqual(['flex'])
  })
  it('cantidad opts drop a habit whose daily target is below the reto when that data is known', () => {
    const rows = [
      h({ id: 'low', log_type: 'quantity', quantity_unit: 'times', quantity_target: 1 }),
      h({ id: 'ok', log_type: 'quantity', quantity_unit: 'times', quantity_target: 2 }),
    ]
    expect(eligibleGroupHabits(rows, none, { kind: 'cantidad', unit: 'times', target: 2 }).map((x) => x.id)).toEqual(['ok'])
  })
  it('keeps the order it was given', () => {
    expect(eligibleGroupHabits([h({ id: 'z' }), h({ id: 'a' })], none).map((x) => x.id)).toEqual(['z', 'a'])
  })
})

describe('habitDraftFromReto', () => {
  it('marca keeps today\'s weekly check-in draft', () => {
    expect(habitDraftFromReto({ kind: 'marca', name: 'Ir al gym', icon: 'barbell', targetPerWeek: 3, requiresPhoto: false }, 'rosa')).toMatchObject({
      name: 'Ir al gym',
      frequency: { type: 'weekly', target: 3 },
      logType: 'none',
      quantity: null,
    })
  })
  it('cantidad sets quantity log and the reto quantity', () => {
    const quantity = { unit: 'times' as const, label: null, target: 1, step: 1, display: 'base' as const, glassMl: 250 }
    expect(habitDraftFromReto({ kind: 'cantidad', name: 'Flexiones', icon: 'barbell', quantity }, 'rosa')).toMatchObject({
      name: 'Flexiones',
      frequency: { type: 'daily' },
      logType: 'quantity',
      quantity,
      requiresPhoto: false,
    })
  })
})
