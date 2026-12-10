import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER = '22222222-2222-4222-8222-222222222222'
const TARGET = '33333333-3333-4333-8333-333333333333'

const m = vi.hoisted(() => ({
  order: [] as string[],
  getUser: vi.fn(),
  profile: vi.fn(),
  update: vi.fn(),
  updateEq: vi.fn(),
  insert: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidateTag: vi.fn(), revalidatePath: m.revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: {
      getUser: (...a: unknown[]) => {
        m.order.push('gate')
        return m.getUser(...a)
      },
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    m.order.push('client')
    return {
      from: (t: string) => {
        if (t === 'admin_actions') return { insert: m.insert }
        if (t === 'profiles') {
          return {
            select: () => ({ eq: () => ({ maybeSingle: async () => m.profile() }) }),
            update: (row: unknown) => ({
              eq: async (...a: unknown[]) => {
                m.update(row)
                return m.updateEq(...a)
              },
            }),
          }
        }
        throw new Error('unexpected table ' + t)
      },
    }
  },
}))

import { setUserDiscoverable } from '@/app/(admin)/admin/usuarios/actions'

function form(o: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}
const to = (q: string) => `NEXT_REDIRECT:/admin/usuarios/${TARGET}?${q}`

beforeEach(() => {
  vi.clearAllMocks()
  m.order.length = 0
  process.env.ADMIN_USER_IDS = ADMIN
  m.getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
  m.profile.mockResolvedValue({ data: { username: 'x', deleted_at: null }, error: null })
  m.updateEq.mockResolvedValue({ error: null })
  m.insert.mockResolvedValue({ error: null })
})

describe('setUserDiscoverable', () => {
  it('non-admin -> notFound, nothing touched', async () => {
    m.getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.order).toEqual(['gate'])
    expect(m.update).not.toHaveBeenCalled()
  })
  it('bad id -> list with error=invalid', async () => {
    await expect(setUserDiscoverable(form({ userId: 'x', discoverable: 'false' }))).rejects.toThrow('NEXT_REDIRECT:/admin/usuarios?error=invalid')
  })
  it.each(['', 'on', 'TRUE', '1', 'yes'])('strict boolean: %j is invalid', async (v) => {
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: v }))).rejects.toThrow(to('error=invalid'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('missing boolean is invalid', async () => {
    await expect(setUserDiscoverable(form({ userId: TARGET }))).rejects.toThrow(to('error=invalid'))
  })
  it('missing profile -> not_found', async () => {
    m.profile.mockResolvedValue({ data: null, error: null })
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow(to('error=not_found'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('deleted account -> deleted', async () => {
    m.profile.mockResolvedValue({ data: { username: 'x', deleted_at: '2026-01-01' }, error: null })
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow(to('error=deleted'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('hides: only that column, audit oculta', async () => {
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow(to('ok=hidden'))
    expect(m.update).toHaveBeenCalledWith({ discoverable: false })
    expect(m.updateEq).toHaveBeenCalledWith('id', TARGET)
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: TARGET, action: 'set_discoverable', detail: 'oculta' })
  })
  it('shows: audit visible', async () => {
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'true' }))).rejects.toThrow(to('ok=shown'))
    expect(m.update).toHaveBeenCalledWith({ discoverable: true })
    expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ detail: 'visible' }))
  })
  it('update failure -> failed, no audit', async () => {
    m.updateEq.mockResolvedValue({ error: { message: 'x' } })
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow(to('error=failed'))
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('audit failure -> audit_failed', async () => {
    m.insert.mockResolvedValue({ error: { message: 'x' } })
    await expect(setUserDiscoverable(form({ userId: TARGET, discoverable: 'false' }))).rejects.toThrow(to('error=audit_failed'))
  })
})
