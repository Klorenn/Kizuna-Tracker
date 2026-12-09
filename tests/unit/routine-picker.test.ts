import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { RoutineList } from '@/components/logs/RoutinePicker'
import { startFromRoutine } from '@/lib/workout-form'

const routines = [
  { id: 'r1', name: 'Pierna A', exerciseIds: ['a', 'b', 'c'] },
  { id: 'r2', name: 'Empuje', exerciseIds: ['a'] },
]
const render = (rs: typeof routines) =>
  renderToStaticMarkup(createElement(RoutineList, { routines: rs, exerciseCount: (r) => r.exerciseIds.length, onPick: () => {} }))

describe('RoutineList', () => {
  test('lista nombres, conteo y el enlace de administración', () => {
    const html = render(routines)
    expect(html).toContain('Pierna A')
    expect(html).toContain('3 ejercicios')
    expect(html).toContain('1 ejercicio<')
    expect(html).toContain('href="/habitos/rutinas"')
    expect(html).toContain('Administrar rutinas')
  })
  test('sin rutinas avisa y mantiene el enlace', () => {
    const html = render([])
    expect(html).toContain('Aún no tienes rutinas.')
    expect(html).toContain('href="/habitos/rutinas"')
  })
})

describe('startFromRoutine', () => {
  const history = [{ date: '2026-11-01', dayTypes: [], exercises: [{ exerciseId: 'a', sets: [{ reps: 5, kg: 80 }] }] }] as never
  test('rellena con el historial y salta los archivados', () => {
    const r = startFromRoutine(routines[0].exerciseIds, history, new Set(['a', 'c']))
    expect(r).toEqual({
      ok: true,
      exercises: [
        { exerciseId: 'a', sets: [{ reps: '5', kg: '80' }] },
        { exerciseId: 'c', sets: [{ reps: '', kg: '' }] },
      ],
    })
  })
  test('sin ejercicios activos devuelve error', () => {
    expect(startFromRoutine(['a'], history, new Set())).toEqual({
      ok: false,
      error: 'Esa rutina no tiene ejercicios activos.',
    })
  })
})
