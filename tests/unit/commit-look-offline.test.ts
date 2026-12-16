import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { commitBackgroundPref } from '@/components/BackgroundRow'
import { isLookDirty, writeLookPrefs } from '@/lib/look-prefs'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    },
  })
  vi.stubGlobal('navigator', { onLine: false })
})
afterEach(() => vi.unstubAllGlobals())

describe('commitBackgroundPref offline', () => {
  it('applies and keeps the choice without calling the server or reverting', async () => {
    const shown = { current: 'liso' as const }
    const apply = vi.fn((v: typeof shown.current) => {
      shown.current = v
    })
    const save = vi.fn(async () => ({ ok: true as const }))
    const msg = await commitBackgroundPref(
      'olas',
      shown,
      apply,
      (v) => writeLookPrefs({ background: v }),
      save,
    )
    expect(msg).toBeNull()
    expect(shown.current).toBe('olas')
    expect(apply.mock.calls).toEqual([['olas']])
    expect(save).not.toHaveBeenCalled()
    expect(isLookDirty()).toBe(true)
  })

  it('server refusal online still reverts', async () => {
    vi.stubGlobal('navigator', { onLine: true })
    const shown = { current: 'liso' as const }
    const apply = vi.fn((v: typeof shown.current) => {
      shown.current = v
    })
    const msg = await commitBackgroundPref(
      'aurora',
      shown,
      apply,
      (v) => writeLookPrefs({ background: v }),
      async () => ({ ok: false, error: 'Este fondo está disponible con Kizuna Plus.' }),
    )
    expect(msg).toBe('Este fondo está disponible con Kizuna Plus.')
    expect(shown.current).toBe('liso')
    expect(apply.mock.calls).toEqual([['aurora'], ['liso']])
  })
})
