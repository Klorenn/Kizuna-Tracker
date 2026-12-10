import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ID = '33333333-3333-4333-8333-333333333333'

const { getUser, eq, is, update, revalidatePath } = vi.hoisted(() => ({
  getUser: vi.fn(),
  is: vi.fn(),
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

import { reopenFeedback, resolveFeedback } from '@/app/(admin)/admin/reportes/actions'
import { parseReportFilters } from '@/lib/feedback/feedback'

function form(id: string) {
  const fd = new FormData()
  fd.set('id', id)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_USER_IDS = ADMIN
  is.mockResolvedValue({ error: null })
  eq.mockImplementation(() => Object.assign(Promise.resolve({ error: null }), { is }))
  update.mockReturnValue({ eq })
  getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
})

describe.each([
  ['resolveFeedback', resolveFeedback],
  ['reopenFeedback', reopenFeedback],
])('%s gate', (_n, action) => {
  it('does not write for a non-admin', async () => {
    getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(action(form(ID))).rejects.toThrow()
    expect(update).not.toHaveBeenCalled()
  })
  it('does not write for an anonymous caller', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(action(form(ID))).rejects.toThrow()
    expect(update).not.toHaveBeenCalled()
  })
  it('does not write a non-uuid id', async () => {
    await action(form('1 or 1=1'))
    expect(update).not.toHaveBeenCalled()
  })
})

describe('resolveFeedback', () => {
  it('stamps resolved_at and resolved_by with the admin and revalidates', async () => {
    await resolveFeedback(form(ID))
    expect(update).toHaveBeenCalledWith({ resolved_at: expect.any(String), resolved_by: ADMIN })
    expect(eq).toHaveBeenCalledWith('id', ID)
    expect(is).toHaveBeenCalledWith('resolved_at', null)
    expect(revalidatePath).toHaveBeenCalledWith('/admin/reportes')
    expect(revalidatePath).toHaveBeenCalledWith('/admin')
  })
})

describe('reopenFeedback', () => {
  it('clears resolved_at and resolved_by and revalidates', async () => {
    await reopenFeedback(form(ID))
    expect(update).toHaveBeenCalledWith({ resolved_at: null, resolved_by: null })
    expect(eq).toHaveBeenCalledWith('id', ID)
    expect(revalidatePath).toHaveBeenCalledWith('/admin/reportes')
  })
})

describe('parseReportFilters tab', () => {
  it('defaults to pendientes', () => {
    expect(parseReportFilters({}).tab).toBe('pendientes')
  })
  it('accepts solucionados', () => {
    expect(parseReportFilters({ tab: 'solucionados' }).tab).toBe('solucionados')
  })
  it('falls back to pendientes on junk', () => {
    expect(parseReportFilters({ tab: 'x' }).tab).toBe('pendientes')
  })
})
