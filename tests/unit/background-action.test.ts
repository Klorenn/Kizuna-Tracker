import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
  BACKGROUND_PREF_KEY,
  FREE_BACKGROUNDS,
  isPhotoDataUrl,
  parseBackground,
  readRememberedBackground,
  rememberBackground,
  backgroundVars,
  parseBackgroundLevel,
  parsePhotoFrame,
  parseSurfaceLevel,
  surfaceAttr,
  surfaceVars,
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

describe('espejo del fondo en el dispositivo (sobrevive al wipe de cookies nativo)', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
        clear: () => store.clear(),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('guarda y lee un preset; descarta basura', () => {
    expect(readRememberedBackground()).toBeNull()
    rememberBackground('olas')
    expect(store.get(BACKGROUND_PREF_KEY)).toBe('olas')
    expect(readRememberedBackground()).toBe('olas')
    store.set(BACKGROUND_PREF_KEY, 'nope')
    expect(readRememberedBackground()).toBeNull()
  })

  it('también recuerda foto (la JPEG sigue en otra clave; esto solo restaura data-bg)', () => {
    rememberBackground('foto')
    expect(readRememberedBackground()).toBe('foto')
  })
})

describe('intensidad y superficies', () => {
  it.each([10, 50, 80])('ver el fondo al %s%% es gratis', async (v) => {
    await expect(setBackgroundStrength(v)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('bg_strength', String(v), expect.objectContaining({ httpOnly: true, path: '/' }))
  })

  it('la intensidad máxima pide Kizuna Plus', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    await expect(setBackgroundStrength(100)).resolves.toEqual({
      ok: false,
      error: 'La intensidad máxima está disponible con Kizuna Plus.',
    })
    expect(set).not.toHaveBeenCalled()
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setBackgroundStrength(100)).resolves.toEqual({ ok: true })
  })

  it('botones sólidos gratis; cualquier transparencia pide Kizuna Plus', async () => {
    await expect(setSurface(0)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('surface', '0', expect.objectContaining({ httpOnly: true }))
    set.mockReset()
    await expect(setSurface(40)).resolves.toEqual({ ok: false, error: 'Inicia sesión para usar esta opción.' })
    expect(set).not.toHaveBeenCalled()
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    maybeSingle.mockResolvedValue({ data: { status: 'active', expires_at: '2099-01-01T00:00:00.000Z' } })
    await expect(setSurface(40)).resolves.toEqual({ ok: true })
    expect(set).toHaveBeenCalledWith('surface', '40', expect.objectContaining({ httpOnly: true }))
  })

  it('rechazan valores desconocidos', async () => {
    await expect(setBackgroundStrength(85)).resolves.toEqual({ ok: false, error: 'Esa intensidad no está disponible.' })
    await expect(setSurface(35)).resolves.toEqual({ ok: false, error: 'Esa opción no está disponible.' })
    expect(set).not.toHaveBeenCalled()
  })

  it('sin cookie: intensidad normal y superficies sólidas', () => {
    expect(parseBackgroundLevel(undefined)).toBe(80)
    expect(parseBackgroundLevel('30')).toBe(30)
    expect(parseBackgroundLevel('35')).toBe(80)
    // what an earlier version stored
    expect(parseBackgroundLevel('suave')).toBe(50)
    expect(parseBackgroundLevel('normal')).toBe(80)
    expect(parseBackgroundLevel('intenso')).toBe(100)
    expect(backgroundVars(30)).toEqual({ '--bg-k': '0.3' })
    expect(parseSurfaceLevel(undefined)).toBe(0)
    expect(parseSurfaceLevel('x')).toBe(0)
    expect(parseSurfaceLevel('60')).toBe(60)
    expect(parseSurfaceLevel('35')).toBe(0)
    // what an earlier version stored
    expect(parseSurfaceLevel('cristal')).toBe(40)
    expect(parseSurfaceLevel('solida')).toBe(0)
  })

  it('cada nivel deja más fondo a la vista, y los botones llenos ceden menos', () => {
    expect(surfaceAttr(0)).toBe('solida')
    expect(surfaceAttr(20)).toBe('cristal')
    expect(surfaceVars(0)).toEqual({ '--glass-solid': '100%', '--glass-accent': '100%', '--glass-bar': '100%' })
    expect(surfaceVars(80)).toEqual({ '--glass-solid': '20%', '--glass-accent': '60%', '--glass-bar': '44%' })
  })

  it('el encuadre de la foto vuelve a valores usables', () => {
    expect(parsePhotoFrame(null)).toEqual({ x: 50, y: 50, zoom: 1 })
    expect(parsePhotoFrame('no json')).toEqual({ x: 50, y: 50, zoom: 1 })
    expect(parsePhotoFrame('{"x":10,"y":90,"zoom":2}')).toEqual({ x: 10, y: 90, zoom: 2 })
    expect(parsePhotoFrame('{"x":-5,"y":400,"zoom":99}')).toEqual({ x: 0, y: 100, zoom: 3 })
    expect(parsePhotoFrame('{"x":"a","zoom":null}')).toEqual({ x: 50, y: 50, zoom: 1 })
  })

  it('cada fondo de catálogo está en un grupo del selector, una sola vez; la foto es Subir', () => {
    const catalog = BACKGROUNDS.filter((b) => b !== 'foto')
    const grouped = BACKGROUND_GROUPS.flatMap((g) => g.items)
    expect([...grouped].sort()).toEqual([...catalog].sort())
    expect(grouped).not.toContain('foto')
  })

  it('cada fondo tiene su regla en el CSS (menos liso, que no pinta nada)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/app/globals.css', 'utf8')
    for (const b of BACKGROUNDS) {
      if (b !== 'liso') expect(css, b).toContain(`[data-bg="${b}"]`)
    }
  })
})
