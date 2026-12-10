import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const GRANT = '55555555-5555-4555-8555-555555555555'

const m = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  updateUserById: vi.fn(),
  insert: vi.fn(),
  profile: vi.fn(),
  grant: vi.fn(),
  revalidatePath: vi.fn(),
}))

function chain(result: () => unknown) {
  const c: Record<string, unknown> = {}
  for (const k of ['select', 'eq', 'is']) c[k] = () => c
  c.maybeSingle = async () => result()
  return c
}

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: m.getUser } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: m.rpc,
    auth: { admin: { updateUserById: m.updateUserById } },
    from: (t: string) => {
      if (t === 'admin_actions') return { insert: m.insert }
      if (t === 'profiles') return chain(m.profile)
      if (t === 'plus_grants') return chain(m.grant)
      throw new Error('unexpected table ' + t)
    },
  }),
}))

import { grantPlus, revokePlusGrant, suspendUser, unsuspendUser } from '@/app/(admin)/admin/usuarios/actions'

function form(o: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}
const grantForm = () => form({ userId: ID, months: '3', reason: 'beta' })
const revokeForm = () => form({ userId: ID, grantId: GRANT, confirm: 'on' })
const suspendForm = (userId = ID) => form({ userId, reason: 'abuso', confirm: 'on' })
const unsuspendForm = () => form({ userId: ID })
const to = (q: string) => `NEXT_REDIRECT:/admin/usuarios/${ID}?${q}`

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_USER_IDS = ADMIN
  m.getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
  m.rpc.mockResolvedValue({ error: null })
  m.updateUserById.mockResolvedValue({ error: null })
  m.insert.mockResolvedValue({ error: null })
  m.profile.mockResolvedValue({ data: { username: 'pau', deleted_at: null }, error: null })
  m.grant.mockResolvedValue({ data: { id: GRANT, user_id: ID }, error: null })
})

const cases: [string, (fd: FormData) => Promise<never>, () => FormData][] = [
  ['grantPlus', grantPlus, grantForm],
  ['revokePlusGrant', revokePlusGrant, revokeForm],
  ['suspendUser', suspendUser, () => suspendForm()],
  ['unsuspendUser', unsuspendUser, unsuspendForm],
]

describe.each(cases)('%s gate', (_n, fn, mk) => {
  it('non-admin -> notFound and no writes', async () => {
    m.getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(fn(mk())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.rpc).not.toHaveBeenCalled()
    expect(m.updateUserById).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('invalid user id -> no calls', async () => {
    const fd = mk()
    fd.set('userId', 'nope')
    await expect(fn(fd)).rejects.toThrow('NEXT_REDIRECT:/admin/usuarios?error=invalid')
    expect(m.rpc).not.toHaveBeenCalled()
    expect(m.updateUserById).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
})

describe('grantPlus', () => {
  it('grants, audits, redirects', async () => {
    await expect(grantPlus(grantForm())).rejects.toThrow(to('ok=granted'))
    expect(m.rpc).toHaveBeenCalledWith('grant_plus', { p_username: 'pau', p_months: 3, p_reason: 'beta' })
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'grant_plus', detail: '3 meses: beta' })
    expect(m.revalidatePath).toHaveBeenCalledWith('/admin')
  })
  it('deleted profile -> deleted', async () => {
    m.profile.mockResolvedValue({ data: { username: 'pau', deleted_at: 'x' }, error: null })
    await expect(grantPlus(grantForm())).rejects.toThrow(to('error=deleted'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('missing profile -> not_found', async () => {
    m.profile.mockResolvedValue({ data: null, error: null })
    await expect(grantPlus(grantForm())).rejects.toThrow(to('error=not_found'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('invalid months -> invalid, no calls', async () => {
    const fd = grantForm()
    fd.set('months', '99')
    await expect(grantPlus(fd)).rejects.toThrow(to('error=invalid'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('audit failure keeps the grant', async () => {
    m.insert.mockResolvedValue({ error: { message: 'x' } })
    await expect(grantPlus(grantForm())).rejects.toThrow(to('error=audit_failed'))
    expect(m.rpc).toHaveBeenCalledTimes(1)
  })
  it('forever: months null, audited as Para siempre', async () => {
    const fd = grantForm()
    fd.set('months', 'forever')
    await expect(grantPlus(fd)).rejects.toThrow(to('ok=granted'))
    expect(m.rpc).toHaveBeenCalledWith('grant_plus', { p_username: 'pau', p_months: null, p_reason: 'beta' })
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'grant_plus', detail: 'Para siempre: beta' })
  })
  it('an active forever gift -> forever_active, no audit', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'plus_forever_active' } })
    await expect(grantPlus(grantForm())).rejects.toThrow(to('error=forever_active'))
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('rpc failure -> failed, no audit', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'x' } })
    await expect(grantPlus(grantForm())).rejects.toThrow(to('error=failed'))
    expect(m.insert).not.toHaveBeenCalled()
  })
})

describe('revokePlusGrant', () => {
  it.each([['missing', null], ['not on', 'yes']])('confirm %s -> invalid, nothing read or written', async (_n, value) => {
    const fd = revokeForm()
    if (value === null) fd.delete('confirm')
    else fd.set('confirm', value)
    await expect(revokePlusGrant(fd)).rejects.toThrow(to('error=invalid'))
    expect(m.grant).not.toHaveBeenCalled()
    expect(m.rpc).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('canonicalizes uppercase ids', async () => {
    const fd = form({ userId: ID.toUpperCase(), grantId: GRANT.toUpperCase(), confirm: 'on' })
    await expect(revokePlusGrant(fd)).rejects.toThrow(to('ok=revoked'))
    expect(m.rpc).toHaveBeenCalledWith('revoke_plus_grant', { p_id: GRANT })
  })
  it('revokes and audits', async () => {
    await expect(revokePlusGrant(revokeForm())).rejects.toThrow(to('ok=revoked'))
    expect(m.rpc).toHaveBeenCalledWith('revoke_plus_grant', { p_id: GRANT })
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'revoke_plus', detail: GRANT })
  })
  it('grant of another user -> not_found', async () => {
    m.grant.mockResolvedValue({ data: { id: GRANT, user_id: OTHER }, error: null })
    await expect(revokePlusGrant(revokeForm())).rejects.toThrow(to('error=not_found'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
  it('missing grant -> not_found', async () => {
    m.grant.mockResolvedValue({ data: null, error: null })
    await expect(revokePlusGrant(revokeForm())).rejects.toThrow(to('error=not_found'))
  })
  it('bad grant id -> invalid', async () => {
    const fd = revokeForm()
    fd.set('grantId', 'x')
    await expect(revokePlusGrant(fd)).rejects.toThrow(to('error=invalid'))
    expect(m.rpc).not.toHaveBeenCalled()
  })
})

describe('suspendUser', () => {
  it.each([['missing', null], ['not on', 'yes']])('confirm %s -> invalid, no ban, no audit', async (_n, value) => {
    const fd = suspendForm()
    if (value === null) fd.delete('confirm')
    else fd.set('confirm', value)
    await expect(suspendUser(fd)).rejects.toThrow(to('error=invalid'))
    expect(m.profile).not.toHaveBeenCalled()
    expect(m.updateUserById).not.toHaveBeenCalled()
    expect(m.rpc).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('blocks self', async () => {
    await expect(suspendUser(suspendForm(ADMIN))).rejects.toThrow(`NEXT_REDIRECT:/admin/usuarios/${ADMIN}?error=self`)
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('blocks self given an uppercased id', async () => {
    await expect(suspendUser(suspendForm(ADMIN.toUpperCase()))).rejects.toThrow(`NEXT_REDIRECT:/admin/usuarios/${ADMIN}?error=self`)
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('blocks an admin listed in uppercase in the allowlist', async () => {
    process.env.ADMIN_USER_IDS = `${ADMIN},${ID.toUpperCase()}`
    await expect(suspendUser(suspendForm(ID.toUpperCase()))).rejects.toThrow(to('error=target_admin'))
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('blocks other admins', async () => {
    process.env.ADMIN_USER_IDS = `${ADMIN},${ID}`
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('error=target_admin'))
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('blocks deleted accounts', async () => {
    m.profile.mockResolvedValue({ data: { username: 'pau', deleted_at: 'x' }, error: null })
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('error=deleted'))
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('bans, revokes sessions, audits in order', async () => {
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('ok=suspended'))
    expect(m.updateUserById).toHaveBeenCalledWith(ID, { ban_duration: '876000h' })
    expect(m.rpc).toHaveBeenCalledWith('admin_revoke_sessions', { p_user: ID })
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'suspend', detail: 'abuso' })
    const o = (f: { mock: { invocationCallOrder: number[] } }) => f.mock.invocationCallOrder[0]
    expect(o(m.updateUserById)).toBeLessThan(o(m.rpc))
    expect(o(m.rpc)).toBeLessThan(o(m.insert))
  })
  it('ban failure -> failed, no audit', async () => {
    m.updateUserById.mockResolvedValue({ error: { message: 'x' } })
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('error=failed'))
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('session revoke failure still audits and reports failed', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'x' } })
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('error=sessions_failed'))
    expect(m.insert).toHaveBeenCalledTimes(1)
  })
  it('sessions and audit both failing prefers sessions_failed', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'x' } })
    m.insert.mockResolvedValue({ error: { message: 'y' } })
    await expect(suspendUser(suspendForm())).rejects.toThrow(to('error=sessions_failed'))
  })
})

describe('unsuspendUser', () => {
  it('does not need a confirm field', async () => {
    await expect(unsuspendUser(form({ userId: ID }))).rejects.toThrow(to('ok=unsuspended'))
  })
  it('blocks deleted without a GoTrue call', async () => {
    m.profile.mockResolvedValue({ data: { username: 'pau', deleted_at: 'x' }, error: null })
    await expect(unsuspendUser(unsuspendForm())).rejects.toThrow(to('error=deleted'))
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('profile read error fails closed with no GoTrue call', async () => {
    m.profile.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(unsuspendUser(unsuspendForm())).rejects.toThrow(to('error=failed'))
    expect(m.updateUserById).not.toHaveBeenCalled()
  })
  it('unbans and audits', async () => {
    await expect(unsuspendUser(unsuspendForm())).rejects.toThrow(to('ok=unsuspended'))
    expect(m.updateUserById).toHaveBeenCalledWith(ID, { ban_duration: 'none' })
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ID, action: 'unsuspend', detail: null })
  })
  it('unban failure -> failed, no audit', async () => {
    m.updateUserById.mockResolvedValue({ error: { message: 'x' } })
    await expect(unsuspendUser(unsuspendForm())).rejects.toThrow(to('error=failed'))
    expect(m.insert).not.toHaveBeenCalled()
  })
})
