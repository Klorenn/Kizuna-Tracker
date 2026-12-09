import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const revalidatePath = vi.fn()
let user: { id: string } | null = { id: 'u1' }

const client = {
  auth: { getUser: async () => ({ data: { user } }) },
  rpc,
}

vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => client }))
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }))

import { deleteRoutine, saveRoutine } from '@/app/(app)/registros/routine-actions'

beforeEach(() => {
  rpc.mockReset()
  revalidatePath.mockReset()
  rpc.mockResolvedValue({ data: 'r1', error: null })
  user = { id: 'u1' }
})

describe('saveRoutine', () => {
  it('trims the name, calls save_routine and returns the id', async () => {
    const r = await saveRoutine({ id: null, name: '  Pierna ', exerciseIds: ['e1', 'e2'] })
    expect(r).toEqual({ ok: true, id: 'r1' })
    expect(rpc).toHaveBeenCalledWith('save_routine', { p_id: null, p_name: 'Pierna', p_exercise_ids: ['e1', 'e2'] })
  })

  it('rejects an empty name without calling the database', async () => {
    const r = await saveRoutine({ id: null, name: '   ', exerciseIds: ['e1'] })
    expect(r).toEqual({ ok: false, error: 'Ponle un nombre a la rutina.' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('maps routine_limit to the limit copy', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'routine_limit' } })
    const r = await saveRoutine({ id: null, name: 'A', exerciseIds: ['e1'] })
    expect(r).toEqual({ ok: false, error: 'Puedes tener hasta 10 rutinas. Borra alguna para crear otra.' })
  })

  it('revalidates the routine pages on success', async () => {
    await saveRoutine({ id: null, name: 'A', exerciseIds: ['e1'] })
    expect(revalidatePath).toHaveBeenCalledWith('/habitos/rutinas')
    expect(revalidatePath).toHaveBeenCalledWith('/habitos/[id]/entrenamiento', 'page')
  })

  it('revalidates the day views that show the routine name', async () => {
    await saveRoutine({ id: 'r1', name: 'A', exerciseIds: ['e1'] })
    expect(revalidatePath).toHaveBeenCalledWith('/habitos/[id]', 'page')
    expect(revalidatePath).toHaveBeenCalledWith('/resumen')
    expect(revalidatePath).toHaveBeenCalledWith('/')
  })

  it('does not revalidate on error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'routine_limit' } })
    await saveRoutine({ id: null, name: 'A', exerciseIds: ['e1'] })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('requires a session', async () => {
    user = null
    const r = await saveRoutine({ id: null, name: 'A', exerciseIds: ['e1'] })
    expect(r.ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('deleteRoutine', () => {
  it('calls delete_routine and revalidates', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const r = await deleteRoutine('r1')
    expect(r).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('delete_routine', { p_id: 'r1' })
    expect(revalidatePath).toHaveBeenCalledWith('/habitos/rutinas')
  })

  it('maps routine_not_found', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'routine_not_found' } })
    const r = await deleteRoutine('r1')
    expect(r).toEqual({ ok: false, error: 'No encontramos esa rutina.' })
  })
})
