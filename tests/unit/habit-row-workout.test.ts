import { describe, expect, it } from 'vitest'
import { isWorkoutTapFlow } from '@/components/habit-row-equal'
import { logEntryHref } from '@/lib/log-text'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '../..')

describe('isWorkoutTapFlow (Gym en Hoy: un toque = registrar)', () => {
  it('solo workout plano sin foto ni pasos', () => {
    expect(
      isWorkoutTapFlow({ items: [], requiresPhoto: false, logType: 'workout' }),
    ).toBe(true)
    expect(
      isWorkoutTapFlow({ items: [], requiresPhoto: true, logType: 'workout' }),
    ).toBe(false)
    expect(
      isWorkoutTapFlow({
        items: [{ id: 'i', label: 'x', requiresPhoto: false, checked: false, time: null }],
        requiresPhoto: false,
        logType: 'workout',
      }),
    ).toBe(false)
    expect(
      isWorkoutTapFlow({ items: [], requiresPhoto: false, logType: 'reading' }),
    ).toBe(false)
  })

  it('el destino del registro es la página de entrenamiento del día', () => {
    expect(logEntryHref('h1', 'workout', '2026-12-16')).toBe(
      '/habitos/h1/entrenamiento?fecha=2026-12-16',
    )
  })
})

describe('HabitRow workout: un toque abre registrar, no checkbox vacío', () => {
  it('workoutFlow marca el día y navega al entrenamiento (como lectura/tiempo)', () => {
    const src = readFileSync(join(root, 'src/components/HabitRow.tsx'), 'utf8')
    expect(src).toContain('workoutFlow')
    expect(src).toContain('isWorkoutTapFlow')
    expect(src).toContain('openWorkout')
    const open = src.slice(src.indexOf('function openWorkout'), src.indexOf('function toggle()'))
    expect(open).toContain('assertOnline')
    expect(open).toContain('checkIn')
    expect(open).toContain('logEntryHref')
    expect(src).toMatch(/if \(!current && workoutFlow\) return openWorkout/)
  })
})
