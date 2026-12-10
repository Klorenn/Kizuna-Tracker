import { describe, expect, it, vi } from 'vitest'
import { invitePrefetcher } from '@/lib/invite-prefetch'

type R = { ok: true; url: string } | { ok: false; error: string }

describe('invitePrefetcher', () => {
  it('one load per signed-in user: another account in the same tab never reuses it', async () => {
    let n = 0
    const load = vi.fn(async (): Promise<R> => ({ ok: true, url: `u${++n}` }))
    const get = invitePrefetcher(load, 60_000)
    expect(await get('alice', 0)).toEqual({ ok: true, url: 'u1' })
    expect(await get('alice', 10)).toEqual({ ok: true, url: 'u1' })
    expect(await get('bob', 20)).toEqual({ ok: true, url: 'u2' })
    expect(load).toHaveBeenCalledTimes(2)
  })
  it('expires after the ttl', async () => {
    const load = vi.fn(async (): Promise<R> => ({ ok: true, url: 'x' }))
    const get = invitePrefetcher(load, 1000)
    await get('alice', 0)
    await get('alice', 1001)
    expect(load).toHaveBeenCalledTimes(2)
  })
  it('a failure is not kept: the next call tries again', async () => {
    const load = vi.fn(async (): Promise<R> => ({ ok: false, error: 'x' }))
    const get = invitePrefetcher(load, 60_000)
    await get('alice', 0)
    await get('alice', 1)
    expect(load).toHaveBeenCalledTimes(2)
  })
  it('a thrown load becomes a failure', async () => {
    const get = invitePrefetcher(async () => {
      throw new Error('net')
    }, 60_000)
    expect(await get('alice', 0)).toMatchObject({ ok: false })
  })
})
