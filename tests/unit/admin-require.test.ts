import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser } }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  },
}))

import { requireAdmin } from '@/lib/admin/require-admin'

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_USER_IDS = ADMIN
  getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
})

describe('requireAdmin', () => {
  it('resolves the user id for an admin', async () => {
    await expect(requireAdmin()).resolves.toEqual({ userId: ADMIN })
  })
  it('404s for another user', async () => {
    getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND')
  })
  it('sends a signed-out visitor to the admin login (returning to /admin after sign-in)', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(requireAdmin()).rejects.toThrow('NEXT_REDIRECT:/login?next=/admin')
  })
  it('404s when ADMIN_USER_IDS is unset', async () => {
    delete process.env.ADMIN_USER_IDS
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
