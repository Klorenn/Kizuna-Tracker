import { describe, expect, it } from 'vitest'
import { archivedNote, dropArchived, editRoutineDraft, moveItem, routinesFromRows, validateRoutine } from '@/domain/routines'

describe('validateRoutine', () => {
  it('trims the name', () => {
    expect(validateRoutine('  Pierna A ', ['a'])).toEqual({ ok: true, name: 'Pierna A' })
  })
  it('rejects a blank name', () => {
    expect(validateRoutine('   ', ['a'])).toEqual({ ok: false, error: 'Ponle un nombre a la rutina.' })
  })
  it('rejects a name over 40 chars', () => {
    expect(validateRoutine('x'.repeat(41), ['a'])).toEqual({
      ok: false,
      error: 'El nombre puede tener hasta 40 caracteres.',
    })
    expect(validateRoutine('x'.repeat(40), ['a']).ok).toBe(true)
  })
  it('rejects empty, too many and duplicate exercises', () => {
    expect(validateRoutine('R', [])).toEqual({ ok: false, error: 'Agrega al menos un ejercicio.' })
    const many = Array.from({ length: 21 }, (_, i) => `e${i}`)
    expect(validateRoutine('R', many)).toEqual({ ok: false, error: 'Una rutina puede tener hasta 20 ejercicios.' })
    expect(validateRoutine('R', ['a', 'a'])).toEqual({ ok: false, error: 'Ese ejercicio ya está en la rutina.' })
  })
})

describe('routinesFromRows', () => {
  it('sorts exercises by position and routines by name', () => {
    const out = routinesFromRows([
      { id: '1', name: 'Torso', workout_routine_exercises: [{ exercise_id: 'x', position: 0 }] },
      {
        id: '2',
        name: 'Pierna',
        workout_routine_exercises: [
          { exercise_id: 'b', position: 1 },
          { exercise_id: 'a', position: 0 },
        ],
      },
    ])
    expect(out.map((r) => r.name)).toEqual(['Pierna', 'Torso'])
    expect(out[0]).toEqual({ id: '2', name: 'Pierna', exerciseIds: ['a', 'b'] })
  })
})

describe('moveItem', () => {
  it('swaps with the neighbour', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })
  it('is a no-op at the edges and does not mutate', () => {
    const list = ['a', 'b']
    expect(moveItem(list, 0, -1)).toEqual(['a', 'b'])
    expect(moveItem(list, 1, 1)).toEqual(['a', 'b'])
    expect(moveItem(list, 0, 1)).not.toBe(list)
    expect(list).toEqual(['a', 'b'])
  })
})

describe('editRoutineDraft', () => {
  const draft = { name: 'A', exerciseIds: ['a', 'b'] }
  it('appends and ignores duplicates', () => {
    expect(editRoutineDraft(draft, { type: 'add', id: 'c' }).exerciseIds).toEqual(['a', 'b', 'c'])
    expect(editRoutineDraft(draft, { type: 'add', id: 'a' })).toEqual(draft)
  })
  it('removes by index', () => {
    expect(editRoutineDraft(draft, { type: 'remove', index: 0 }).exerciseIds).toEqual(['b'])
  })
  it('moves via moveItem', () => {
    expect(editRoutineDraft(draft, { type: 'move', index: 1, dir: -1 }).exerciseIds).toEqual(['b', 'a'])
  })
  it('renames and keeps the draft immutable', () => {
    expect(editRoutineDraft(draft, { type: 'rename', name: 'B' }).name).toBe('B')
    expect(draft).toEqual({ name: 'A', exerciseIds: ['a', 'b'] })
  })
})

describe('dropArchived', () => {
  const active = new Set(['a', 'c'])
  it('keeps active ids in order and counts the dropped ones', () => {
    expect(dropArchived(['a', 'b', 'c', 'd'], active)).toEqual({ ids: ['a', 'c'], dropped: 2 })
  })
  it('drops nothing when all are active', () => {
    expect(dropArchived(['c', 'a'], active)).toEqual({ ids: ['c', 'a'], dropped: 0 })
  })
  it('can leave an empty list', () => {
    expect(dropArchived(['b'], active)).toEqual({ ids: [], dropped: 1 })
  })
})

describe('archivedNote', () => {
  it('is null when nothing was dropped', () => {
    expect(archivedNote(0)).toBeNull()
  })
  it('uses singular and plural', () => {
    expect(archivedNote(1)).toBe('Quitamos 1 ejercicio archivado de esta rutina.')
    expect(archivedNote(2)).toBe('Quitamos 2 ejercicios archivados de esta rutina.')
  })
})
