import { beforeEach, describe, expect, it, vi } from 'vitest'

const set = vi.fn()
const del = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ set, delete: del }) }))
const getUser = vi.fn()
const maybeSingle = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser },
    from: (table: string) => ({
      select: () => ({ maybeSingle, is: async () => ({ data: table === 'plus_grants' ? [] : null, error: null }) }),
    }),
  }),
}))

import { setColor } from '@/app/theme-actions'

beforeEach(() => {
  set.mockReset()
  del.mockReset()
  getUser.mockResolvedValue({ data: { user: null } })
  maybeSingle.mockResolvedValue({ data: null })
})

describe('setColor', () => {
  it.each(['indigo', 'sakura', 'matcha', 'yuzu'])('stores free color %s in the color cookie', async (color) => {
    await expect(setColor(color)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('color', color, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      httpOnly: true,
      secure: false,
    })
  })

  it('needs no session: it only touches the cookie store (the mock exposes nothing else)', async () => {
    await expect(setColor('sakura')).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('a named colour replaces an active custom one', async () => {
    await expect(setColor('sakura')).resolves.toEqual({ ok: true })
    expect(del).toHaveBeenCalledWith('color_custom')
  })

  it('requires an active Plus account for premium colors', async () => {
    await expect(setColor('umi')).resolves.toEqual({ ok: false, error: 'Inicia sesión para usar este color.' })
    expect(set).not.toHaveBeenCalled()
  })

  it('stores premium colors only with an active Plus entitlement', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setColor('umi')).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('refuses anything else without touching the cookie', async () => {
    for (const bad of ['', 'SAKURA', 'rojo', 'sakura;path=/', 'dark', 42 as unknown as string, null as unknown as string]) {
      await expect(setColor(bad)).resolves.toEqual({ ok: false, error: 'Ese color no está disponible.' })
    }
    expect(set).not.toHaveBeenCalled()
  })
})
