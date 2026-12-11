import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
let signedIn = true
let inviteRow: unknown = { inviter_id: 'inv-1' }
let profileRow: unknown = { username: 'pau_k', display_name: 'Pau Koh', avatar_path: null, avatar_preset: null }

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    rpc,
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'gt', 'lt', 'is']) builder[m] = () => builder
      builder.maybeSingle = async () => ({ data: table === 'invites' ? inviteRow : profileRow, error: null })
      return builder
    },
  }),
}))
vi.mock('@/lib/viewer', () => ({
  getSessionUser: async () => (signedIn ? { id: 'me', email: null } : null),
}))
vi.mock('@/app/(app)/amigos/actions', () => ({ acceptInviteAction: vi.fn() }))
const { redirect } = vi.hoisted(() => ({ redirect: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect }))

import InvitePage from '@/app/invite/[code]/page'

beforeEach(() => {
  rpc.mockReset()
  redirect.mockClear()
  signedIn = true
  inviteRow = { inviter_id: 'inv-1' }
  profileRow = { username: 'pau_k', display_name: 'Pau Koh', avatar_path: null, avatar_preset: null }
})

describe('invite page', () => {
  it('never accepts on render: only the read-only preview is called', async () => {
    rpc.mockResolvedValue({ data: { username: 'pau_k', displayName: 'Pau Koh' }, error: null })
    await InvitePage({ params: Promise.resolve({ code: 'abc' }) })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('invite_preview', { p_code: 'abc' })
    expect(rpc).not.toHaveBeenCalledWith('accept_invite', expect.anything())
  })

  it('also does not accept when the preview is empty', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await InvitePage({ params: Promise.resolve({ code: 'abc' }) })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['invite_preview'])
  })

  it('without an account: no login redirect — create the account first, invite rides along as next', async () => {
    signedIn = false
    const page = await InvitePage({ params: Promise.resolve({ code: 'abc' }) })
    expect(redirect).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
    const html = renderToStaticMarkup(createElement(() => page))
    expect(html).toContain('@pau_k')
    expect(html).toContain('Crear mi cuenta')
    expect(html).toContain('href="/registro?next=%2Finvite%2Fabc"')
    expect(html).toContain('Ya tengo cuenta')
    expect(html).toContain('href="/login?next=%2Finvite%2Fabc"')
  })

  it('without an account and without a live invite: generic landing, still create-account first', async () => {
    signedIn = false
    inviteRow = null
    const page = await InvitePage({ params: Promise.resolve({ code: 'abc' }) })
    const html = renderToStaticMarkup(createElement(() => page))
    expect(html).toContain('Crear mi cuenta')
    expect(html).not.toContain('@pau_k')
  })
})
