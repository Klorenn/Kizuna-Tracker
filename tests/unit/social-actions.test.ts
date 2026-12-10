import { beforeEach, describe, expect, it, vi } from 'vitest'

const CHECKIN = '33333333-3333-4333-8333-333333333333'
const OWNER = '22222222-2222-4222-8222-222222222222'

type R = { data: unknown; error: unknown }
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<R>>()
let owner: R = { data: { user_id: OWNER }, error: null }
let signedIn = true

const client = {
  auth: { getUser: async () => ({ data: { user: signedIn ? { id: 'me' } : null }, error: null }) },
  rpc,
  from: () => {
    const c: Record<string, unknown> = {}
    for (const m of ['select', 'eq']) c[m] = () => c
    c.maybeSingle = async () => owner
    return c
  },
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => client }))
const pushUnsent = vi.fn(async (...args: unknown[]) => void args)
vi.mock('@/lib/notify', () => ({ notify: vi.fn(), pushUnsent: (...a: unknown[]) => pushUnsent(...a) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { nudgeFriend, reactToCheckin } = await import('@/app/(app)/amigos/social-actions')

beforeEach(() => {
  rpc.mockReset()
  pushUnsent.mockClear()
  owner = { data: { user_id: OWNER }, error: null }
  signedIn = true
})

describe('reactToCheckin', () => {
  it('sets the reaction through the RPC and pushes the owner right away (deferred)', async () => {
    rpc.mockResolvedValue({ data: '🔥', error: null })
    expect(await reactToCheckin(CHECKIN, '🔥')).toEqual({ ok: true, mine: '🔥' })
    expect(rpc).toHaveBeenCalledWith('react_to_checkin', { p_checkin: CHECKIN, p_emoji: '🔥' })
    expect(pushUnsent).toHaveBeenCalledWith(OWNER, 'checkin_reaction', { defer: true })
  })

  it('null removes it and pushes nothing', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await reactToCheckin(CHECKIN, null)).toEqual({ ok: true, mine: null })
    expect(rpc).toHaveBeenCalledWith('react_to_checkin', { p_checkin: CHECKIN, p_emoji: null })
    expect(pushUnsent).not.toHaveBeenCalled()
  })

  it('never pushes for your own check-in', async () => {
    owner = { data: { user_id: 'me' }, error: null }
    rpc.mockResolvedValue({ data: '💪', error: null })
    await reactToCheckin(CHECKIN, '💪')
    expect(pushUnsent).not.toHaveBeenCalled()
  })

  it('refuses an unknown emoji or a bad id without calling the database', async () => {
    expect((await reactToCheckin(CHECKIN, '😀')).ok).toBe(false)
    expect((await reactToCheckin('nope', '🔥')).ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('a refused RPC (not visible, gone) is a friendly error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'checkin_not_found' } })
    expect(await reactToCheckin(CHECKIN, '🔥')).toEqual({ ok: false, error: 'Este registro ya no está disponible.' })
    expect(pushUnsent).not.toHaveBeenCalled()
  })

  it('needs a session', async () => {
    signedIn = false
    expect((await reactToCheckin(CHECKIN, '🔥')).ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('nudgeFriend', () => {
  it('sends through the RPC and pushes the friend right away (deferred)', async () => {
    rpc.mockResolvedValue({ data: 'Gimnasio', error: null })
    expect(await nudgeFriend(OWNER)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('send_nudge', { p_receiver: OWNER })
    expect(pushUnsent).toHaveBeenCalledWith(OWNER, 'nudge', { defer: true })
  })

  it('already nudged today: says so, and the button can switch to its sent state', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'already_nudged' } })
    expect(await nudgeFriend(OWNER)).toEqual({ ok: false, error: 'Ya le diste un empujón hoy', state: 'sent' })
    expect(pushUnsent).not.toHaveBeenCalled()
  })

  it('nothing pending any more', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'nothing_pending' } })
    expect(await nudgeFriend(OWNER)).toEqual({ ok: false, error: 'Ya no le queda nada pendiente hoy.', state: 'none' })
  })

  it('a bad id never reaches the database', async () => {
    expect((await nudgeFriend('x')).ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })
})
