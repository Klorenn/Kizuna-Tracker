import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ID = '33333333-3333-4333-8333-333333333333'

const { getUser, eq, update, revalidatePath } = vi.hoisted(() => ({
  getUser: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => ({ update }) }),
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import { setFeedbackStatus } from '@/app/(admin)/admin/reportes/actions'

function form(id: string, status: string) {
  const fd = new FormData()
  fd.set('id', id)
  fd.set('status', status)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_USER_IDS = ADMIN
  eq.mockResolvedValue({ error: null })
  update.mockReturnValue({ eq })
  getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
})

describe('setFeedbackStatus', () => {
  it('does not write for a non-admin user', async () => {
    getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(setFeedbackStatus(form(ID, 'hecho'))).rejects.toThrow()
    expect(update).not.toHaveBeenCalled()
  })

  it('does not write for an anonymous caller', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(setFeedbackStatus(form(ID, 'hecho'))).rejects.toThrow()
    expect(update).not.toHaveBeenCalled()
  })

  it('does not write an invalid status', async () => {
    await setFeedbackStatus(form(ID, 'borrado'))
    expect(update).not.toHaveBeenCalled()
  })

  it('does not write a non-uuid id', async () => {
    await setFeedbackStatus(form('1 or 1=1', 'hecho'))
    expect(update).not.toHaveBeenCalled()
  })

  it('updates status and updated_at for an admin and revalidates', async () => {
    await setFeedbackStatus(form(ID, 'hecho'))
    expect(update).toHaveBeenCalledWith({ status: 'hecho', updated_at: expect.any(String) })
    expect(eq).toHaveBeenCalledWith('id', ID)
    expect(revalidatePath).toHaveBeenCalledWith('/admin/reportes')
  })
})
