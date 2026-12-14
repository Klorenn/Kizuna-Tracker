import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { adminBarVisible } from '@/lib/admin/admin-bar'
import { ADMIN_PLUS_REASON, ensureAdminPlusWith } from '@/lib/admin/admin-plus'

type Read = { data: { id: string }[] | null; error: { message: string } | null }

function fakeDb(read: Read, insertError: { message: string } | null = null) {
  const insert = vi.fn(async () => ({ error: insertError }))
  const filters: unknown[][] = []
  const query = {
    eq: (...a: unknown[]) => (filters.push(['eq', ...a]), query),
    is: (...a: unknown[]) => (filters.push(['is', ...a]), query),
    limit: async () => read,
  }
  const db = { from: vi.fn(() => ({ select: () => query, insert })) }
  return { db: db as never, insert, filters }
}

describe('un admin siempre tiene Kizuna Plus', () => {
  beforeEach(() => vi.clearAllMocks())

  it('si ya tiene un regalo sin fecha de fin, no escribe nada', async () => {
    const { db, insert, filters } = fakeDb({ data: [{ id: 'g1' }], error: null })
    await expect(ensureAdminPlusWith(db, 'admin-1')).resolves.toBe(true)
    expect(insert).not.toHaveBeenCalled()
    expect(filters).toEqual([
      ['eq', 'user_id', 'admin-1'],
      ['is', 'revoked_at', null],
      ['is', 'expires_at', null],
    ])
  })

  it('si no lo tiene, le crea uno sin fecha de fin', async () => {
    const { db, insert } = fakeDb({ data: [], error: null })
    await expect(ensureAdminPlusWith(db, 'admin-1')).resolves.toBe(true)
    expect(insert).toHaveBeenCalledWith({ user_id: 'admin-1', expires_at: null, reason: ADMIN_PLUS_REASON })
  })

  it('si la lectura falla no escribe a ciegas', async () => {
    const { db, insert } = fakeDb({ data: null, error: { message: 'boom' } })
    await expect(ensureAdminPlusWith(db, 'admin-1')).resolves.toBe(false)
    expect(insert).not.toHaveBeenCalled()
  })

  it('avisa cuando no pudo crearlo', async () => {
    const { db } = fakeDb({ data: [], error: null }, { message: 'nope' })
    await expect(ensureAdminPlusWith(db, 'admin-1')).resolves.toBe(false)
  })
})

describe('franja de administración', () => {
  it('se muestra salvo que el admin la haya ocultado', () => {
    expect(adminBarVisible(undefined)).toBe(true)
    expect(adminBarVisible('shown')).toBe(true)
    expect(adminBarVisible('hidden')).toBe(false)
  })
})
