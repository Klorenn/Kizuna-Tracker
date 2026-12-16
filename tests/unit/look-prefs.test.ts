import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOOK_PREF_KEY,
  clearLookDirty,
  commitLookChange,
  isLookDirty,
  markLookDirty,
  parseLookPrefs,
  readLookPrefs,
  writeLookPrefs,
} from '@/lib/look-prefs'
import { BACKGROUND_PREF_KEY } from '@/lib/background'

function stubStorage() {
  const store = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    },
  })
  return store
}

beforeEach(() => {
  stubStorage()
  vi.stubGlobal('navigator', { onLine: true })
})
afterEach(() => vi.unstubAllGlobals())

describe('look-prefs storage', () => {
  it('parseLookPrefs ignores junk and keeps only known fields', () => {
    expect(parseLookPrefs(null)).toBeNull()
    expect(parseLookPrefs('nope')).toBeNull()
    expect(parseLookPrefs(JSON.stringify({ theme: 'dark' }))).toEqual({ theme: 'dark', dirty: false })
    expect(parseLookPrefs(JSON.stringify({ theme: 'neon', strength: 85 }))).toBeNull()
  })

  it('writeLookPrefs merges, mirrors bg to kizuna:bg, and can mark dirty', () => {
    writeLookPrefs({ theme: 'light', background: 'olas' })
    expect(readLookPrefs()?.theme).toBe('light')
    expect(readLookPrefs()?.background).toBe('olas')
    expect(window.localStorage.getItem(BACKGROUND_PREF_KEY)).toBe('olas')
    expect(window.localStorage.getItem(LOOK_PREF_KEY)).toContain('"theme":"light"')

    writeLookPrefs({ color: 'sakura' }, { dirty: true })
    expect(readLookPrefs()?.theme).toBe('light')
    expect(readLookPrefs()?.color).toBe('sakura')
    expect(isLookDirty()).toBe(true)

    clearLookDirty()
    expect(isLookDirty()).toBe(false)
    markLookDirty()
    expect(isLookDirty()).toBe(true)
  })

  it('rejects unknown enum values when writing', () => {
    writeLookPrefs({ theme: 'neon' as never, color: 'indigo', background: 'nope' as never })
    const prefs = readLookPrefs()
    expect(prefs?.theme).toBeUndefined()
    expect(prefs?.color).toBe('indigo')
    expect(prefs?.background).toBeUndefined()
  })
})

describe('commitLookChange', () => {
  it('applies, persists, saves online, and keeps the choice on success', async () => {
    const apply = vi.fn()
    const persistLocal = vi.fn()
    const saveRemote = vi.fn(async () => ({ ok: true as const }))
    const markSynced = vi.fn()
    await expect(
      commitLookChange({
        next: 'sakura',
        previous: 'indigo',
        apply,
        persistLocal,
        saveRemote,
        stillCurrent: () => true,
        markSynced,
      }),
    ).resolves.toEqual({ ok: true })
    expect(apply).toHaveBeenCalledWith('sakura')
    expect(persistLocal).toHaveBeenCalled()
    expect(saveRemote).toHaveBeenCalledWith('sakura')
    expect(markSynced).toHaveBeenCalled()
  })

  it('reverts when the server refuses (Plus, invalid, …)', async () => {
    const apply = vi.fn()
    const persistLocal = vi.fn()
    const saveRemote = vi.fn(async () => ({ ok: false as const, error: 'Este color está disponible con Kizuna Plus.' }))
    await expect(
      commitLookChange({
        next: 'umi',
        previous: 'indigo',
        apply,
        persistLocal,
        saveRemote,
        stillCurrent: () => true,
      }),
    ).resolves.toEqual({ ok: false, error: 'Este color está disponible con Kizuna Plus.', reverted: true })
    expect(apply.mock.calls).toEqual([['umi'], ['indigo']])
    expect(persistLocal).toHaveBeenCalledTimes(2)
  })

  it('does not revert when offline: keeps the choice and skips the server', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const apply = vi.fn()
    const persistLocal = vi.fn()
    const saveRemote = vi.fn(async () => ({ ok: true as const }))
    await expect(
      commitLookChange({
        next: 'dark',
        previous: 'light',
        apply,
        persistLocal,
        saveRemote,
        stillCurrent: () => true,
      }),
    ).resolves.toEqual({ ok: true, pending: true })
    expect(apply.mock.calls).toEqual([['dark']])
    expect(saveRemote).not.toHaveBeenCalled()
    expect(persistLocal).toHaveBeenCalled()
  })

  it('does not revert when the save throws (network drop)', async () => {
    const apply = vi.fn()
    const persistLocal = vi.fn()
    const saveRemote = vi.fn(async () => {
      throw new Error('Failed to fetch')
    })
    await expect(
      commitLookChange({
        next: 'olas',
        previous: 'liso',
        apply,
        persistLocal,
        saveRemote,
        stillCurrent: () => true,
      }),
    ).resolves.toEqual({ ok: true, pending: true })
    expect(apply.mock.calls).toEqual([['olas']])
  })

  it('a later choice already replaced next: refusal does not revert', async () => {
    const apply = vi.fn()
    await commitLookChange({
      next: 'sakura',
      previous: 'indigo',
      apply,
      persistLocal: () => {},
      saveRemote: async () => ({ ok: false, error: 'no' }),
      stillCurrent: () => false,
    })
    expect(apply.mock.calls).toEqual([['sakura']])
  })
})
