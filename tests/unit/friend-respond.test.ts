import { beforeEach, describe, expect, it, vi } from 'vitest'

const U2 = '22222222-2222-4222-8222-222222222222'
type Call = { table: string; op: string; filters: [string, unknown][] }
const calls: Call[] = []
type R = { data?: unknown; error?: unknown; count?: number }
let results: Record<string, R | (() => R)> = {}
const rpc = vi.fn()

function chain(call: Call, key: string) {
  const c: Record<string, unknown> = {}
  for (const m of ['eq', 'or', 'select', 'in', 'is', 'gt', 'lt', 'order', 'limit', 'contains', 'filter']) {
    c[m] = (col: string, v: unknown) => {
      if (m === 'eq') call.filters.push([col, v])
      return c
    }
  }
  const result = () => {
    const r = results[key] ?? { data: [{ id: 'f1', requester_id: U2 }], error: null }
    return typeof r === 'function' ? r() : r
  }
  c.maybeSingle = async () => result()
  c.then = (res: (v: unknown) => unknown) => res(result())
  return c
}

const client = {
  auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) },
  rpc,
  from: (table: string) => {
    const make = (op: string) => () => {
      const call = { table, op, filters: [] }
      calls.push(call)
      return chain(call, `${table}.${op}`)
    }
    return { select: make('select'), update: make('update'), delete: make('delete'), insert: make('insert') }
  },
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => client }))
const notifyMock = vi.fn(async (...args: unknown[]) => void args)
const pushUnsentMock = vi.fn(async (...args: unknown[]) => void args)
vi.mock('@/lib/notify', () => ({
  notify: (...a: unknown[]) => notifyMock(...a),
  pushUnsent: (...a: unknown[]) => pushUnsentMock(...a),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/lib/activity-feed', () => ({ loadFeedPage: vi.fn() }))
class Redirect extends Error {}
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Redirect(url)
  },
}))

const { respondFriendRequest } = await import('@/app/(app)/amigos/actions')

beforeEach(() => {
  calls.length = 0
  results = {}
  rpc.mockReset()
  notifyMock.mockClear()
  pushUnsentMock.mockClear()
})

describe('respondFriendRequest', () => {
  it('accepting only ever updates a pending row', async () => {
    expect(await respondFriendRequest('f1', true)).toEqual({ ok: true })
    const update = calls.find((c) => c.table === 'friendships' && c.op === 'update')
    expect(update?.filters).toContainEqual(['status', 'pending'])
    expect(update?.filters).toContainEqual(['id', 'f1'])
  })

  it('an already accepted (or gone) row reports the request no longer exists', async () => {
    results['friendships.update'] = { data: [], error: null }
    expect(await respondFriendRequest('f1', true)).toEqual({ ok: false, error: 'Esta solicitud ya no existe.' })
  })
})

const { acceptFriendRequestFrom, acceptInviteAction, sendFriendRequest } = await import('@/app/(app)/amigos/actions')
const { notificationView } = await import('@/lib/notification-copy')

describe('accepting a friend tells the other person', () => {
  beforeEach(() => {
    results['public_profiles.select'] = { data: { username: 'yo', display_name: 'Yo Mismo' }, error: null }
  })
  const payload = { from_id: 'me', from_username: 'yo', from_name: 'Yo Mismo' }

  it('respondFriendRequest(accept) notifies the requester', async () => {
    await respondFriendRequest('f1', true)
    expect(notifyMock).toHaveBeenCalledWith(U2, 'friend_accepted', payload, { defer: true })
  })
  it('declining notifies nobody', async () => {
    results['friendships.delete'] = { data: [{ id: 'f1' }], error: null }
    await respondFriendRequest('f1', false)
    expect(notifyMock).not.toHaveBeenCalled()
  })
  it('a stale accept notifies nobody', async () => {
    results['friendships.update'] = { data: [], error: null }
    await respondFriendRequest('f1', true)
    expect(notifyMock).not.toHaveBeenCalled()
  })
  it('acceptFriendRequestFrom notifies the requester', async () => {
    await acceptFriendRequestFrom(U2)
    expect(notifyMock).toHaveBeenCalledWith(U2, 'friend_accepted', payload, { defer: true })
  })
  // invite_joined is written by accept_invite itself, exactly once per new friendship (pgTAP:
  // invite_joined.test.sql covers double submits and unrelated friendships). The action only pushes it.
  it('joining through an invite pushes the row accept_invite wrote, then redirects', async () => {
    rpc.mockResolvedValue({ data: U2, error: null })
    await expect(acceptInviteAction('abc')).rejects.toBeInstanceOf(Redirect)
    expect(pushUnsentMock).toHaveBeenCalledWith(U2, 'invite_joined', { defer: true })
    expect(notifyMock).not.toHaveBeenCalled()
  })
  it('a double submit never inserts a notification from the app', async () => {
    rpc.mockResolvedValue({ data: U2, error: null })
    await expect(acceptInviteAction('abc')).rejects.toBeInstanceOf(Redirect)
    await expect(acceptInviteAction('abc')).rejects.toBeInstanceOf(Redirect)
    expect(notifyMock).not.toHaveBeenCalled()
  })
  it('a failed invite notifies nobody', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'invite_expired' } })
    await expect(acceptInviteAction('abc')).rejects.toBeInstanceOf(Redirect)
    expect(notifyMock).not.toHaveBeenCalled()
    expect(pushUnsentMock).not.toHaveBeenCalled()
  })
  it('a mutual request accepts only a still-pending row and notifies once', async () => {
    results['friendships.select'] = { data: [{ id: 'f9', requester_id: U2, addressee_id: 'me', status: 'pending' }], error: null }
    expect(await sendFriendRequest(U2)).toEqual({ ok: true, status: 'accepted' })
    const update = calls.find((c) => c.table === 'friendships' && c.op === 'update')
    expect(update?.filters).toContainEqual(['status', 'pending'])
    expect(notifyMock).toHaveBeenCalledWith(U2, 'friend_accepted', payload, { defer: true })
  })
  it('double tap on a mutual request: the second update touches no row and notifies nobody', async () => {
    results['friendships.select'] = { data: [{ id: 'f9', requester_id: U2, addressee_id: 'me', status: 'pending' }], error: null }
    results['friendships.update'] = { data: [], error: null }
    expect(await sendFriendRequest(U2)).toEqual({ ok: true, status: 'accepted' })
    expect(notifyMock).not.toHaveBeenCalled()
  })
})

describe('copy', () => {
  it('friend_accepted', () => {
    expect(notificationView('friend_accepted', { from_name: 'Ana', from_username: 'ana' })).toEqual({
      title: 'Ana aceptó tu solicitud de amistad',
      body: '@ana',
      url: '/amigos',
    })
    expect(notificationView('friend_accepted', {})).toEqual({
      title: 'Aceptaron tu solicitud de amistad',
      body: 'Ya pueden ver su actividad en Amigos.',
      url: '/amigos',
    })
  })
  it('invite_joined', () => {
    expect(notificationView('invite_joined', { from_name: 'Ana', from_username: 'ana' })).toEqual({
      title: 'Ana se unió con tu invitación',
      body: 'Ahora son amigos. @ana',
      url: '/amigos',
    })
    expect(notificationView('invite_joined', {})).toEqual({
      title: 'Alguien se unió con tu invitación',
      body: 'Ahora son amigos.',
      url: '/amigos',
    })
  })
})

describe('createInvite reuses a live link', async () => {
  const { createInvite } = await import('@/app/(app)/amigos/actions')
  it('returns the freshest live invite instead of creating one (the share button prefetches it)', async () => {
    results['invites.select'] = { data: { code: 'live1' }, error: null }
    const r = await createInvite()
    expect(r).toMatchObject({ ok: true })
    expect(r.ok && r.url.endsWith('/invite/live1')).toBe(true)
    expect(rpc).not.toHaveBeenCalled()
    const read = calls.find((c) => c.table === 'invites')
    expect(read?.filters).toContainEqual(['inviter_id', 'me'])
  })
  it('creates one when none is live', async () => {
    results['invites.select'] = { data: null, error: null }
    rpc.mockResolvedValue({ data: 'new1', error: null })
    const r = await createInvite()
    expect(r.ok && r.url.endsWith('/invite/new1')).toBe(true)
    expect(rpc).toHaveBeenCalledWith('create_invite')
  })
})

describe('createInvite at the 5-live-links cap', async () => {
  const { createInvite } = await import('@/app/(app)/amigos/actions')
  it('falls back to the newest live invite even with less than a day left', async () => {
    let read = 0
    results['invites.select'] = () => (read++ === 0 ? { data: null, error: null } : { data: { code: 'short1' }, error: null })
    rpc.mockResolvedValue({ data: null, error: { message: 'invite_limit' } })
    const r = await createInvite()
    expect(r.ok && r.url.endsWith('/invite/short1')).toBe(true)
  })
  it('no live invite at all: the clear limit message', async () => {
    results['invites.select'] = { data: null, error: null }
    rpc.mockResolvedValue({ data: null, error: { message: 'invite_limit' } })
    expect(await createInvite()).toEqual({ ok: false, error: 'Tienes demasiados links activos. Espera a que venzan.' })
  })
})
