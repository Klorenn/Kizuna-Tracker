import { beforeEach, describe, expect, it, vi } from 'vitest'

const set = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ set }) }))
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

import { setBackground } from '@/app/theme-actions'
import { BACKGROUNDS, FREE_BACKGROUNDS, isPhotoDataUrl, parseBackground } from '@/lib/background'

beforeEach(() => {
  set.mockReset()
  getUser.mockResolvedValue({ data: { user: null } })
  maybeSingle.mockResolvedValue({ data: null })
})

describe('setBackground', () => {
  it.each([...FREE_BACKGROUNDS])('guarda el fondo gratis %s en la cookie', async (bg) => {
    await expect(setBackground(bg)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('bg', bg, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      httpOnly: true,
      secure: false,
    })
  })

  it.each(BACKGROUNDS.filter((b) => !FREE_BACKGROUNDS.includes(b)))('%s pide Kizuna Plus', async (bg) => {
    await expect(setBackground(bg)).resolves.toEqual({ ok: false, error: 'Inicia sesión para usar este fondo.' })
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    await expect(setBackground(bg)).resolves.toEqual({ ok: false, error: 'Este fondo está disponible con Kizuna Plus.' })
    expect(set).not.toHaveBeenCalled()
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setBackground(bg)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('rechaza cualquier otra cosa sin tocar la cookie', async () => {
    for (const bad of ['', 'LISO', 'rojo', 'liso;path=/', 42 as unknown as string, null as unknown as string]) {
      await expect(setBackground(bad)).resolves.toEqual({ ok: false, error: 'Ese fondo no está disponible.' })
    }
    expect(set).not.toHaveBeenCalled()
  })
})

describe('preferencia de fondo', () => {
  it('sin cookie o con un valor desconocido es liso', () => {
    expect(parseBackground(undefined)).toBe('liso')
    expect(parseBackground('nope')).toBe('liso')
    expect(parseBackground('olas')).toBe('olas')
  })

  it('solo pinta una imagen en data URL', () => {
    expect(isPhotoDataUrl('data:image/jpeg;base64,AAAA')).toBe(true)
    expect(isPhotoDataUrl('data:image/jpeg;base64,AA") , url("https://x')).toBe(false)
    expect(isPhotoDataUrl('https://example.com/a.jpg')).toBe(false)
    expect(isPhotoDataUrl('data:text/html;base64,AAAA')).toBe(false)
    expect(isPhotoDataUrl(null)).toBe(false)
  })
})
