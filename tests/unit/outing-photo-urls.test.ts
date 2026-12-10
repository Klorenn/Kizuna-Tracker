import { describe, expect, it, vi } from 'vitest'
import { signOutingPhotos } from '@/lib/outing-photo-urls'

describe('signOutingPhotos', () => {
  const paths: Record<string, string> = { a: 'u1/a.jpg', b: 'u1/b.jpg', c: '' }

  it('resolves each path through the caller, then signs them all in ONE batch', async () => {
    const photoPath = vi.fn(async (id: string) => paths[id] ?? null)
    const signMany = vi.fn(async (ps: string[]) => ps.map((p) => ({ path: p, signedUrl: `https://s/${p}` })))
    const out = await signOutingPhotos({ photoPath, signMany }, ['a', 'b', 'c', 'x'])
    expect(signMany).toHaveBeenCalledOnce()
    expect(signMany).toHaveBeenCalledWith(['u1/a.jpg', 'u1/b.jpg'])
    expect(out).toEqual(new Map([['a', 'https://s/u1/a.jpg'], ['b', 'https://s/u1/b.jpg']]))
  })

  it('no ids, or no readable photo: never calls storage', async () => {
    const signMany = vi.fn(async () => [])
    expect(await signOutingPhotos({ photoPath: async () => null, signMany }, [])).toEqual(new Map())
    expect(await signOutingPhotos({ photoPath: async () => null, signMany }, ['a'])).toEqual(new Map())
    expect(signMany).not.toHaveBeenCalled()
  })

  it('skips entries storage could not sign, and a storage failure yields no photos', async () => {
    const photoPath = async (id: string) => paths[id] ?? null
    const partial = await signOutingPhotos(
      { photoPath, signMany: async () => [{ path: 'u1/a.jpg', signedUrl: 'https://s/a' }, { path: 'u1/b.jpg', signedUrl: null }] },
      ['a', 'b'],
    )
    expect(partial).toEqual(new Map([['a', 'https://s/a']]))
    const failed = await signOutingPhotos(
      {
        photoPath,
        signMany: async () => {
          throw new Error('boom')
        },
      },
      ['a'],
    )
    expect(failed).toEqual(new Map())
  })
})
