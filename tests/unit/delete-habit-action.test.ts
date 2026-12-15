import { beforeEach, describe, expect, it, vi } from 'vitest'

const ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const U = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PATHS = [`${U}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg`, `${U}/items/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg`]

const m = vi.hoisted(() => ({
  user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' } as { id: string } | null,
  rpc: vi.fn(),
  remove: vi.fn(),
  bucket: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: m.user }, error: null }) }, rpc: m.rpc }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    storage: {
      from: (b: string) => {
        m.bucket(b)
        return { remove: m.remove }
      },
    },
  }),
}))

import { deleteHabit } from '@/app/(app)/habitos/actions'

beforeEach(() => {
  vi.clearAllMocks()
  m.user = { id: U }
  m.rpc.mockResolvedValue({ data: PATHS, error: null })
  m.remove.mockResolvedValue({ error: null })
})

describe('deleteHabit', () => {
  it('needs a session and never calls the RPC without one', async () => {
    m.user = null
    const r = await deleteHabit(ID, 'archived')
    expect(r.ok).toBe(false)
    expect(m.rpc).not.toHaveBeenCalled()
  })

  it('refuses an invalid id without calling the RPC', async () => {
    await expect(deleteHabit('nope', 'archived')).resolves.toEqual({ ok: false, error: 'No encontramos ese hábito.' })
    expect(m.rpc).not.toHaveBeenCalled()
  })

  it('deletes through delete_habit with a lowercase id and removes the returned photos', async () => {
    await expect(deleteHabit(ID.toUpperCase(), 'archived')).resolves.toEqual({ ok: true })
    expect(m.rpc).toHaveBeenCalledWith('delete_habit', { p_id: ID })
    expect(m.bucket).toHaveBeenCalledWith('proofs')
    expect(m.remove).toHaveBeenCalledWith(PATHS)
  })

  it('revalidates every page that shows the habit', async () => {
    await deleteHabit(ID, 'archived')
    const paths = m.revalidatePath.mock.calls.map((c) => c[0])
    expect(paths).toEqual(expect.arrayContaining(['/', '/habitos', '/habitos/archivados', '/resumen', `/habitos/${ID}`]))
  })

  it("redirects home when deleting from the habit's own page", async () => {
    await expect(deleteHabit(ID)).rejects.toThrow('NEXT_REDIRECT:/')
    expect(m.remove).toHaveBeenCalledWith(PATHS)
  })

  it('skips storage when there are no photos', async () => {
    m.rpc.mockResolvedValue({ data: [], error: null })
    await expect(deleteHabit(ID, 'archived')).resolves.toEqual({ ok: true })
    expect(m.remove).not.toHaveBeenCalled()
  })

  it('a storage failure does not fail the delete', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.remove.mockResolvedValue({ error: { message: 'storage down' } })
    await expect(deleteHabit(ID, 'archived')).resolves.toEqual({ ok: true })
    m.remove.mockRejectedValue(new Error('network'))
    await expect(deleteHabit(ID, 'archived')).resolves.toEqual({ ok: true })
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it.each([
    ['habit_in_use', 'Este hábito está en un reto o en un grupo y no se puede eliminar. Si está en un grupo activo, sal del grupo primero. Si es de un reto, archívalo.'],
    ['habit_not_found', 'No encontramos ese hábito.'],
    ['something else', 'No pudimos guardar los cambios. Inténtalo de nuevo.'],
  ])('maps %s to copy and touches nothing else', async (code, copy) => {
    m.rpc.mockResolvedValue({ data: null, error: { message: code } })
    await expect(deleteHabit(ID)).resolves.toEqual({ ok: false, error: copy })
    expect(m.remove).not.toHaveBeenCalled()
    expect(m.revalidatePath).not.toHaveBeenCalled()
  })
})
