import { describe, expect, test } from 'vitest'
import { dayRegisterTarget } from '@/lib/day-register'

const today = '2026-12-08'
const gym = { id: 'h1', logType: 'workout' as const, requiresPhoto: true }

describe('dayRegisterTarget', () => {
  test('a photo gym today opens the camera, not the habit page', () => {
    expect(dayRegisterTarget(gym, today, today)).toEqual({
      href: '/habitos/h1/foto',
      label: 'Registrar el gym',
      needsCheckin: false,
    })
  })

  test('a gym without photo today opens the workout, after the day is marked', () => {
    expect(dayRegisterTarget({ ...gym, requiresPhoto: false }, today, today)).toEqual({
      href: '/habitos/h1/entrenamiento?fecha=2026-12-08',
      label: 'Registrar entrenamiento',
      needsCheckin: true,
    })
  })

  test('a past day is not offered from an empty cell', () => {
    expect(dayRegisterTarget(gym, '2026-12-07', today)).toBeNull()
  })

  test('a plain habit today stays on Hoy', () => {
    expect(dayRegisterTarget({ id: 'h2', logType: 'none' }, today, today)).toBeNull()
  })
})
