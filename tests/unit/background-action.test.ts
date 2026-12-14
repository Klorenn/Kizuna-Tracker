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

import { setBackground, setBackgroundStrength, setSurface } from '@/app/theme-actions'
import {
  BACKGROUNDS,
  BACKGROUND_GROUPS,
  FREE_BACKGROUNDS,
  isPhotoDataUrl,
  parseBackground,
  parseBackgroundStrength,
  parseSurface,
} from '@/lib/background'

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

describe('intensidad y superficies', () => {
  it.each(['suave', 'normal'])('la intensidad %s es gratis', async (v) => {
    await expect(setBackgroundStrength(v)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('bg_strength', v, expect.objectContaining({ httpOnly: true, path: '/' }))
  })

  it('la intensidad máxima pide Kizuna Plus', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    await expect(setBackgroundStrength('intenso')).resolves.toEqual({
      ok: false,
      error: 'La intensidad máxima está disponible con Kizuna Plus.',
    })
    expect(set).not.toHaveBeenCalled()
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setBackgroundStrength('intenso')).resolves.toEqual({ ok: true })
  })

  it('los botones sólidos son gratis y los translúcidos piden Kizuna Plus', async () => {
    await expect(setSurface('solida')).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('surface', 'solida', expect.objectContaining({ httpOnly: true }))
    set.mockReset()
    await expect(setSurface('cristal')).resolves.toEqual({ ok: false, error: 'Inicia sesión para usar esta opción.' })
    expect(set).not.toHaveBeenCalled()
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setSurface('cristal')).resolves.toEqual({ ok: true })
  })

  it('rechazan valores desconocidos', async () => {
    await expect(setBackgroundStrength('máximo')).resolves.toEqual({ ok: false, error: 'Esa intensidad no está disponible.' })
    await expect(setSurface('vidrio')).resolves.toEqual({ ok: false, error: 'Esa opción no está disponible.' })
    expect(set).not.toHaveBeenCalled()
  })

  it('sin cookie: intensidad normal y superficies sólidas', () => {
    expect(parseBackgroundStrength(undefined)).toBe('normal')
    expect(parseBackgroundStrength('intenso')).toBe('intenso')
    expect(parseSurface('x')).toBe('solida')
    expect(parseSurface('cristal')).toBe('cristal')
  })

  it('cada fondo está en un grupo del selector, una sola vez', () => {
    const grouped = BACKGROUND_GROUPS.flatMap((g) => g.items)
    expect([...grouped].sort()).toEqual([...BACKGROUNDS].sort())
  })

  it('cada fondo tiene su regla en el CSS (menos liso, que no pinta nada)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/app/globals.css', 'utf8')
    for (const b of BACKGROUNDS) {
      if (b !== 'liso') expect(css, b).toContain(`[data-bg="${b}"]`)
    }
  })
})
