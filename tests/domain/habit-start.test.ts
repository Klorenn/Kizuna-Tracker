import { describe, expect, it } from 'vitest'
import { startBounds, startLabel, startsOnError } from '@/domain/habit-start'

const today = '2026-12-14'

describe('fecha de inicio de un hábito', () => {
  it('va desde mañana hasta dentro de un año', () => {
    expect(startBounds(today)).toEqual({ min: '2026-12-15', max: '2027-12-14' })
  })

  it('sin fecha empieza hoy', () => {
    expect(startsOnError(null, today)).toBeNull()
    expect(startsOnError(undefined, today)).toBeNull()
    expect(startsOnError('', today)).toBeNull()
  })

  it('acepta los dos extremos', () => {
    expect(startsOnError('2026-12-15', today)).toBeNull()
    expect(startsOnError('2027-12-14', today)).toBeNull()
  })

  it('rechaza hoy, el pasado y más de un año', () => {
    expect(startsOnError('2026-12-14', today)).toMatch(/desde mañana/)
    expect(startsOnError('2026-01-01', today)).toMatch(/desde mañana/)
    expect(startsOnError('2027-12-15', today)).toMatch(/un año/)
  })

  it('rechaza lo que no es una fecha', () => {
    expect(startsOnError('mañana', today)).toMatch(/válida/)
    expect(startsOnError('2027-02-30', today)).toMatch(/válida/)
    expect(startsOnError('2027-2-3', today)).toMatch(/válida/)
  })

  it('dice cuándo empieza', () => {
    expect(startLabel('2026-12-15', today)).toBe('Empieza mañana')
    expect(startLabel('2026-12-21', today)).toBe('Empieza el lun 21 dic')
    expect(startLabel('2027-01-04', today)).toBe('Empieza el lun 4 ene 2027')
    expect(startLabel('2026-12-14', today)).toBe('Empieza hoy')
  })
})
