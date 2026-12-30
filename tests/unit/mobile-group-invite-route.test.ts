import { beforeEach, describe, expect, it, vi } from 'vitest'

const verifyJwt = vi.fn()
const lookupInvite = vi.fn()
const loadInviteFine = vi.fn()
vi.mock('@/lib/supabase/bearer', () => ({ verifyJwt: (jwt: string) => verifyJwt(jwt) }))
vi.mock('@/lib/groups-invite-fine', () => ({ loadInviteFine: (c: string) => loadInviteFine(c) }))
vi.mock('@/lib/groups-invite-server', () => ({ lookupInvite: (a: unknown) => lookupInvite(a), pageInviteKey: (ip: string) => `key:${ip}`, PAGE_LIMIT: { limit: 20, windowSeconds: 900 } }))

import { GET } from '@/app/api/m/group-invite/route'

const get = (code: string, headers: Record<string, string> = { authorization: 'Bearer aaa.bbb.ccc' }) =>
  GET(new Request(`https://kizuna.example/api/m/group-invite?code=${encodeURIComponent(code)}`, { headers: { 'x-real-ip': '9.9.9.9', ...headers } }))
const preview = { name: 'Gym', full: false }

describe('GET /api/m/group-invite', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    verifyJwt.mockResolvedValue({ sub: 'u1' })
  })

  it('401 without a session: nothing is looked up', async () => {
    expect((await get('K7QM4PXD', {})).status).toBe(401)
    expect(lookupInvite).not.toHaveBeenCalled()
  })
  it('looks up the canonical code as the verified person, under the page limiter, and adds the fine', async () => {
    lookupInvite.mockResolvedValue({ kind: 'found', data: { preview, memberGroupId: null } })
    loadInviteFine.mockResolvedValue({ amount: 2000, purpose: 'Asado' })
    const res = await get('k7qm-4pxd')
    expect(lookupInvite).toHaveBeenCalledWith({ code: 'K7QM4PXD', viewerId: 'u1', key: 'key:9.9.9.9', limit: 20, windowSeconds: 900 })
    expect(await res.json()).toEqual({ ok: true, invite: { preview, memberGroupId: null, fine: { amount: 2000, purpose: 'Asado' } } })
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })
  it('a member is told so, without the fine', async () => {
    lookupInvite.mockResolvedValue({ kind: 'found', data: { preview, memberGroupId: 'g1' } })
    expect((await (await get('K7QM4PXD')).json()).invite).toEqual({ preview, memberGroupId: 'g1', fine: null })
    expect(loadInviteFine).not.toHaveBeenCalled()
  })
  it('a code that is malformed or not valid is a null invite; the limit is 429 and a failure 503', async () => {
    expect(await (await get('nope')).json()).toEqual({ ok: true, invite: null })
    expect(lookupInvite).not.toHaveBeenCalled()
    lookupInvite.mockResolvedValueOnce({ kind: 'gone' })
    expect(await (await get('K7QM4PXD')).json()).toEqual({ ok: true, invite: null })
    lookupInvite.mockResolvedValueOnce({ kind: 'blocked' })
    expect((await get('K7QM4PXD')).status).toBe(429)
    lookupInvite.mockResolvedValueOnce({ kind: 'failed' })
    expect((await get('K7QM4PXD')).status).toBe(503)
  })
})
