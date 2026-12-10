import { describe, expect, it } from 'vitest'
import { ACTION_LABEL } from '@/lib/admin/stats'
import { ADMIN_MESSAGES, adminMessage } from '@/lib/admin/actions'
import { fetchListedProfiles } from '@/lib/admin/avatars'

describe('hidden copy', () => {
  it('labels set_discoverable', () => expect(ACTION_LABEL.set_discoverable).toBe('Cambió su visibilidad'))
  it('labels set_hidden', () => expect(ACTION_LABEL.set_hidden).toBe('Ocultó o mostró la cuenta'))
  it('has hidden/shown messages', () => {
    expect(adminMessage('hidden')).toBe(ADMIN_MESSAGES.hidden)
    expect(adminMessage('shown')).toBe(ADMIN_MESSAGES.shown)
  })
})

describe('fetchListedProfiles', () => {
  let cols = ''
  const admin = (res: unknown) =>
    ({
      from: () => ({
        select: (c: string) => {
          cols = c
          return { in: async () => res }
        },
      }),
    }) as never
  it('returns hidden ids only for hidden_by_admin=true, in one query', async () => {
    const r = await fetchListedProfiles(
      admin({
        data: [
          { id: 'a', avatar_path: null, avatar_updated_at: null, avatar_preset: 3, hidden_by_admin: true },
          { id: 'b', avatar_path: null, avatar_updated_at: null, avatar_preset: null, hidden_by_admin: false },
        ],
        error: null,
      }),
      ['a', 'b'],
    )
    expect([...r.hidden]).toEqual(['a'])
    expect(r.avatars.get('a')?.preset).toBe(3)
    expect(cols).toContain('hidden_by_admin')
  })
  it('empty ids -> empty', async () => {
    const r = await fetchListedProfiles(admin({ data: [], error: null }), [])
    expect(r.hidden.size).toBe(0)
  })
  it('error -> empty', async () => {
    const r = await fetchListedProfiles(admin({ data: null, error: { message: 'x' } }), ['a'])
    expect(r.hidden.size).toBe(0)
    expect(r.avatars.size).toBe(0)
  })
})
