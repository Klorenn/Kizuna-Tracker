import { describe, expect, it, vi } from 'vitest'
import {
  DELETE_HABIT_IN_USE,
  DELETE_HABIT_NOT_FOUND,
  adminDeleteHabitCode,
  deleteHabitMessage,
  proofPaths,
  removeProofs,
} from '@/lib/habit-delete'
import { GENERIC } from '@/lib/tracking-copy'

const U = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

describe('deleteHabitMessage', () => {
  it('maps the database codes to Spanish copy', () => {
    expect(deleteHabitMessage('habit_in_use')).toBe('Este hábito está en un reto o en un grupo y no se puede eliminar. Si está en un grupo activo, sal del grupo primero. Si es de un reto, archívalo.')
    expect(DELETE_HABIT_IN_USE).toBe('Este hábito está en un reto o en un grupo y no se puede eliminar. Si está en un grupo activo, sal del grupo primero. Si es de un reto, archívalo.')
    expect(deleteHabitMessage('ERROR: habit_not_found')).toBe('No encontramos ese hábito.')
    expect(DELETE_HABIT_NOT_FOUND).toBe('No encontramos ese hábito.')
  })
  it('falls back to the generic copy', () => {
    expect(deleteHabitMessage('boom')).toBe(GENERIC)
    expect(deleteHabitMessage(undefined)).toBe(GENERIC)
  })
})

describe('adminDeleteHabitCode', () => {
  it('maps in use, not found and anything else', () => {
    expect(adminDeleteHabitCode('habit_in_use')).toBe('habit_in_use')
    expect(adminDeleteHabitCode('habit_not_found')).toBe('not_found')
    expect(adminDeleteHabitCode('timeout')).toBe('failed')
    expect(adminDeleteHabitCode(undefined)).toBe('failed')
  })
})

describe('proofPaths', () => {
  it('keeps only proof-shaped paths', () => {
    const ok = [`${U}/${C}.jpg`, `${U}/items/${C}.jpg`]
    expect(proofPaths([...ok, '../etc/passwd', 3, null, `${U}/x.jpg`])).toEqual(ok)
  })
  it('anything that is not a list is empty', () => {
    expect(proofPaths(null)).toEqual([])
    expect(proofPaths('x')).toEqual([])
  })
})

describe('removeProofs', () => {
  const paths = [`${U}/${C}.jpg`]
  function storage(result: unknown) {
    const remove = vi.fn().mockImplementation(async () => {
      if (result instanceof Error) throw result
      return result
    })
    const from = vi.fn(() => ({ remove }))
    return { client: { storage: { from } }, from, remove }
  }

  it('does nothing without paths', async () => {
    const s = storage({ error: null })
    await expect(removeProofs(s.client, [])).resolves.toBe(true)
    expect(s.remove).not.toHaveBeenCalled()
  })
  it('removes the paths from the proofs bucket', async () => {
    const s = storage({ error: null })
    await expect(removeProofs(s.client, paths)).resolves.toBe(true)
    expect(s.from).toHaveBeenCalledWith('proofs')
    expect(s.remove).toHaveBeenCalledWith(paths)
  })
  it('logs and reports a storage error without throwing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(removeProofs(storage({ error: { message: 'nope' } }).client, paths)).resolves.toBe(false)
    await expect(removeProofs(storage(new Error('network')).client, paths)).resolves.toBe(false)
    expect(log).toHaveBeenCalledTimes(2)
    log.mockRestore()
  })
})
