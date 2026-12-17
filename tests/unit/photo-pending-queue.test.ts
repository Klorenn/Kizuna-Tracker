import { describe, expect, it } from 'vitest'
import {
  parsePhotoPending,
  pendingPhoto,
  withPhotoPending,
  withoutPhotoPending,
  type PhotoPendingEntry,
} from '@/lib/photo-pending-queue'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const e = (habitId: string, day: string): PhotoPendingEntry => ({ habitId, day })

describe('cola local de foto pendiente', () => {
  it('descarta lo mal formado y los repetidos', () => {
    const raw = JSON.stringify([
      e(A, '2026-12-16'),
      e(A, '2026-12-16'),
      { habitId: 'x', day: '2026-12-16' },
      { habitId: B, day: 'hoy' },
      null,
    ])
    expect(parsePhotoPending(raw)).toEqual([e(A, '2026-12-16')])
    expect(parsePhotoPending('no json')).toEqual([])
    expect(parsePhotoPending(null)).toEqual([])
  })

  it('añadir el mismo hábito y día no duplica; quitar lo saca', () => {
    const one = withPhotoPending([], e(A, '2026-12-16'))
    expect(one).toEqual([e(A, '2026-12-16')])
    expect(withPhotoPending(one, e(A, '2026-12-16'))).toEqual(one)
    expect(withPhotoPending(one, e(B, '2026-12-16'))).toHaveLength(2)
    expect(withoutPhotoPending(one, e(A, '2026-12-16'))).toEqual([])
  })

  it('pendingPhoto es true solo para ese hábito y día', () => {
    const q = [e(A, '2026-12-16')]
    expect(pendingPhoto(q, A, '2026-12-16')).toBe(true)
    expect(pendingPhoto(q, A, '2026-12-17')).toBe(false)
    expect(pendingPhoto(q, B, '2026-12-16')).toBe(false)
  })
})
