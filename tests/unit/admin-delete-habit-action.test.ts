import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const HABIT = '66666666-6666-4666-8666-666666666666'
const PATHS = [`${ID}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg`]

const m = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  insert: vi.fn(),
  habit: vi.fn(),
  habitFilters: [] as [string, unknown][],
  remove: vi.fn(),
  bucket: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: m.getUser } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: m.rpc,
    storage: {
      from: (b: string) => {
        m.bucket(b)
        return { remove: m.remove }
      },
    },
    from: (t: string) => {
      if (t === 'admin_actions') return { insert: m.insert }
      if (t === 'habits') {
        const c: Record<string, unknown> = {}
        c.select = () => c
        c.eq = (k: string, v: unknown) => {
          m.habitFilters.push([k, v])
          return c
        }
        c.maybeSingle = async () => m.habit()
        return c
      }
      throw new Error('unexpected table ' + t)
    },
  }),
}))

import { adminDeleteHabit } from '@/app/(admin)/admin/usuarios/actions'

function form(o: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}
const deleteForm = (o: Record<string, string> = {}) => form({ userId: ID, habitId: HABIT, confirm: 'on', ...o })
const to = (q: string) => `NEXT_REDIRECT:/admin/usuarios/${ID}?${q}`

beforeEach(() => {
  vi.clearAllMocks()
  m.habitFilters.length = 0
  process.env.ADMIN_USER_IDS = ADMIN
  m.getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
  m.habit.mockResolvedValue({ data: { id: HABIT }, error: null })
  m.rpc.mockResolvedValue({ data: [{ user_id: ID, name: 'Leer', photo_paths: PATHS }], error: null })
  m.insert.mockResolvedValue({ error: null })
  m.remove.mockResolvedValue({ error: null })
})

describe('adminDeleteHabit', () => {
  it('non-admin -> notFound and no RPC', async () => {
    m.getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.rpc).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('invalid user id -> list page, no RPC', async () => {
    await expect(adminDeleteHabit(deleteForm({ userId: 'nope' }))).rejects.toThrow('NEXT_REDIRECT:/admin/usuarios?error=invalid')
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('invalid habit id -> invalid, no RPC', async () => {
    await expect(adminDeleteHabit(deleteForm({ habitId: 'x' }))).rejects.toThrow(to('error=invalid'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('missing confirmation -> invalid, no RPC', async () => {
    const fd = deleteForm()
    fd.delete('confirm')
    await expect(adminDeleteHabit(fd)).rejects.toThrow(to('error=invalid'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it("a habit that is not this user's -> not_found, no RPC", async () => {
    m.habit.mockResolvedValue({ data: null, error: null })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to('error=not_found'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('a failed ownership read -> failed, no RPC', async () => {
    m.habit.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to('error=failed'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('deletes with lowercase ids, removes photos, audits, redirects', async () => {
    await expect(adminDeleteHabit(deleteForm({ userId: ID.toUpperCase(), habitId: HABIT.toUpperCase() }))).rejects.toThrow(to('ok=habit_deleted'))
    expect(m.habitFilters).toEqual([['id', HABIT], ['user_id', ID]])
    expect(m.rpc).toHaveBeenCalledWith('admin_delete_habit', { p_id: HABIT })
    expect(m.bucket).toHaveBeenCalledWith('proofs')
    expect(m.remove).toHaveBeenCalledWith(PATHS)
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'delete_habit', detail: 'Leer' })
    expect(m.revalidatePath).toHaveBeenCalledWith('/admin')
  })
  it('caps the audit detail at 200 chars', async () => {
    m.rpc.mockResolvedValue({ data: [{ user_id: ID, name: 'x'.repeat(250), photo_paths: [] }], error: null })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to('ok=habit_deleted'))
    expect(m.insert.mock.calls[0][0].detail).toHaveLength(200)
    expect(m.remove).not.toHaveBeenCalled()
  })
  it('a storage failure does not fail the delete', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.remove.mockResolvedValue({ error: { message: 'down' } })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to('ok=habit_deleted'))
    expect(m.insert).toHaveBeenCalledTimes(1)
    log.mockRestore()
  })
  it.each([
    ['habit_in_use', 'habit_in_use'],
    ['habit_not_found', 'not_found'],
    ['boom', 'failed'],
  ])('rpc error %s -> %s, no storage, no audit', async (raw, code) => {
    m.rpc.mockResolvedValue({ data: null, error: { message: raw } })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to(`error=${code}`))
    expect(m.remove).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('audit failure keeps the delete', async () => {
    m.insert.mockResolvedValue({ error: { message: 'x' } })
    await expect(adminDeleteHabit(deleteForm())).rejects.toThrow(to('error=audit_failed'))
    expect(m.rpc).toHaveBeenCalledTimes(1)
  })
})
