import { describe, expect, test } from 'vitest'
import { monthTick, topSegmentId } from '@/lib/chart-labels'

describe('topSegmentId', () => {
  // the total goes on the highest segment that is drawn: a habit with 0 that period draws nothing
  test('el último hábito con valor lleva el total', () => {
    expect(topSegmentId({ gym: 3, ir: 0 }, ['gym', 'ir'])).toBe('gym')
    expect(topSegmentId({ gym: 1, ir: 1 }, ['gym', 'ir'])).toBe('ir')
  })
  test('sin valores no hay total', () => {
    expect(topSegmentId({ gym: 0, ir: 0 }, ['gym', 'ir'])).toBeNull()
  })
})

describe('monthTick', () => {
  test('hasta 6 meses, tres letras', () => {
    expect(monthTick('2026-12', 6)).toBe('Dic')
  })
  test('12 meses caben en 375 px: una letra', () => {
    expect(monthTick('2026-12', 12)).toBe('D')
    expect(monthTick('2026-01', 12)).toBe('E')
  })
})
