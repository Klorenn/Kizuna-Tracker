import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const set = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ set }) }))
const getUser = vi.fn()
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => ({ auth: { getUser } }) }))

import { setAdminBarVisible } from '@/app/admin-bar-actions'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const REFUSED = { ok: false, error: 'No pudimos guardar el cambio.' }

beforeEach(() => {
  set.mockReset()
  vi.stubEnv('ADMIN_USER_IDS', ADMIN)
})
afterEach(() => vi.unstubAllEnvs())

describe('setAdminBarVisible', () => {
  it('un admin la oculta y la vuelve a mostrar', async () => {
    getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
    await expect(setAdminBarVisible(false)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenLastCalledWith('admin_bar', 'hidden', expect.objectContaining({ httpOnly: true, path: '/' }))
    await expect(setAdminBarVisible(true)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenLastCalledWith('admin_bar', 'shown', expect.objectContaining({ httpOnly: true }))
  })

  it('quien no es admin, o no tiene sesión, no toca la cookie', async () => {
    getUser.mockResolvedValue({ data: { user: { id: '22222222-2222-4222-8222-222222222222' } } })
    await expect(setAdminBarVisible(false)).resolves.toEqual(REFUSED)
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(setAdminBarVisible(false)).resolves.toEqual(REFUSED)
    expect(set).not.toHaveBeenCalled()
  })

  it('rechaza un valor que no es sí o no', async () => {
    getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
    await expect(setAdminBarVisible('hidden' as unknown as boolean)).resolves.toEqual(REFUSED)
    expect(set).not.toHaveBeenCalled()
  })
})
