import { describe, expect, it } from 'vitest'
import {
  applyPendingItems,
  localDay,
  parseItemQueue,
  pendingChecked,
  sendableItemAs,
  withItemEntry,
  type ItemOfflineEntry,
} from '@/lib/item-queue'

const HABIT = '11111111-1111-4111-8111-111111111111'
const ITEM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ITEM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const e = (itemId: string, day: string, op: 'check' | 'undo', habitId = HABIT): ItemOfflineEntry => ({
  habitId,
  itemId,
  day,
  op,
})

describe('cola de pasos sin conexión', () => {
  it('reusa localDay del dispositivo', () => {
    expect(localDay(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04')
  })

  it('descarta lo mal formado y los repetidos por item+día', () => {
    const raw = JSON.stringify([
      e(ITEM_A, '2026-12-14', 'check'),
      e(ITEM_A, '2026-12-14', 'undo'),
      { habitId: 'x', itemId: ITEM_B, day: '2026-12-14', op: 'check' },
      { habitId: HABIT, itemId: 'nope', day: '2026-12-14', op: 'check' },
      { habitId: HABIT, itemId: ITEM_B, day: 'hoy', op: 'check' },
      { habitId: HABIT, itemId: ITEM_B, day: '2026-12-14', op: 'borrar' },
      null,
    ])
    expect(parseItemQueue(raw)).toEqual([e(ITEM_A, '2026-12-14', 'check')])
    expect(parseItemQueue('no json')).toEqual([])
    expect(parseItemQueue('{"a":1}')).toEqual([])
    expect(parseItemQueue(null)).toEqual([])
  })

  it('marcar y desmarcar el mismo paso se anulan; otro paso no', () => {
    const one = withItemEntry([], e(ITEM_A, '2026-12-14', 'check'))
    expect(one).toEqual([e(ITEM_A, '2026-12-14', 'check')])
    expect(withItemEntry(one, e(ITEM_A, '2026-12-14', 'check'))).toEqual(one)
    expect(withItemEntry(one, e(ITEM_A, '2026-12-14', 'undo'))).toEqual([])
    expect(withItemEntry(one, e(ITEM_B, '2026-12-14', 'check'))).toHaveLength(2)
    expect(withItemEntry(one, e(ITEM_A, '2026-12-15', 'undo'))).toHaveLength(2)
  })

  it('la fila muestra el cambio que espera por paso', () => {
    const q = [e(ITEM_A, '2026-12-14', 'check'), e(ITEM_B, '2026-12-14', 'undo')]
    expect(pendingChecked(q, ITEM_A, '2026-12-14')).toBe(true)
    expect(pendingChecked(q, ITEM_B, '2026-12-14')).toBe(false)
    expect(pendingChecked(q, ITEM_A, '2026-12-15')).toBeNull()
  })

  it('solo se puede enviar lo de hoy (el RPC de pasos no lleva día)', () => {
    expect(sendableItemAs(e(ITEM_A, '2026-12-14', 'check'), '2026-12-14')).toBe('today')
    expect(sendableItemAs(e(ITEM_A, '2026-12-13', 'check'), '2026-12-14')).toBeNull()
    expect(sendableItemAs(e(ITEM_A, '2026-12-12', 'check'), '2026-12-14')).toBeNull()
  })

  it('aplica pending al checklist del hábito y día; ignora otros', () => {
    const items = [
      { id: ITEM_A, checked: false },
      { id: ITEM_B, checked: true },
    ]
    const q = [
      e(ITEM_A, '2026-12-14', 'check'),
      e(ITEM_B, '2026-12-14', 'undo'),
      e(ITEM_A, '2026-12-15', 'check'),
    ]
    expect(applyPendingItems(items, q, '2026-12-14', HABIT).map((i) => i.checked)).toEqual([true, false])
    expect(applyPendingItems(items, q, '2026-12-14', HABIT)).not.toBe(items)
    expect(applyPendingItems(items, q, '2026-12-16', HABIT)).toBe(items)
    const otherHabit = '22222222-2222-4222-8222-222222222222'
    expect(applyPendingItems(items, q, '2026-12-14', otherHabit)).toBe(items)
  })
})
