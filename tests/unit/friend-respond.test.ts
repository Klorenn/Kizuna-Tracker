import { beforeEach, describe, expect, it, vi } from 'vitest'

const U2 = '22222222-2222-4222-8222-222222222222'
type Call = { table: string; op: string; filters: [string, unknown][] }
const calls: Call[] = []
let results: Record<string, { data?: unknown; error?: unknown }> = {}
const rpc = vi.fn()

function chain(call: Call, key: string) {
  const c: Record<string, unknown> = {}
  for (const m of ['eq', 'or', 'select', 'in', 'is']) {
    c[m] = (col: string, v: unknown) => {
      if (m === 'eq') call.filters.push([col, v])
      return c
    }
  }
  const result = () => results[key] ?? { data: [{ id: 'f1', requester_id: U2 }], error: null }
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
vi.mock('@/lib/notify', () => ({ notify: (...a: unknown[]) => notifyMock(...a) }))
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
