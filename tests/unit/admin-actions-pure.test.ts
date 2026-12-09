import { describe, expect, it } from 'vitest'
import { ADMIN_MESSAGES, adminMessage, canSuspend, parseGrant, parseSuspend } from '@/lib/admin/actions'

const ID = '33333333-3333-4333-8333-333333333333'
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '44444444-4444-4444-8444-444444444444'

function fd(o: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

describe('parseGrant', () => {
  it('accepts and trims', () => {
    expect(parseGrant(fd({ userId: ID, months: '3', reason: '  beta ' }))).toEqual({ ok: true, userId: ID, months: 3, reason: 'beta' })
  })
  it.each(['0', '37', '2.5', 'abc', ''])('rejects months %s', (months) => {
    expect(parseGrant(fd({ userId: ID, months, reason: 'x' }))).toEqual({ ok: false })
  })
  it('rejects bad reason and id', () => {
    expect(parseGrant(fd({ userId: ID, months: '1', reason: '  ' }))).toEqual({ ok: false })
    expect(parseGrant(fd({ userId: ID, months: '1', reason: 'a'.repeat(121) }))).toEqual({ ok: false })
    expect(parseGrant(fd({ userId: 'x', months: '1', reason: 'a' }))).toEqual({ ok: false })
  })
})

describe('parseSuspend', () => {
  it('bounds reason', () => {
    expect(parseSuspend(fd({ userId: ID, reason: 'a'.repeat(200) })).ok).toBe(true)
    expect(parseSuspend(fd({ userId: ID, reason: 'a'.repeat(201) }))).toEqual({ ok: false })
    expect(parseSuspend(fd({ userId: ID, reason: '   ' }))).toEqual({ ok: false })
    expect(parseSuspend(fd({ userId: 'x', reason: 'a' }))).toEqual({ ok: false })
  })
})

describe('canSuspend', () => {
  it('blocks self and other admins', () => {
    expect(canSuspend(A, A, A)).toBe('self')
    expect(canSuspend(A, B, `${A},${B}`)).toBe('target_admin')
    expect(canSuspend(A, C, A)).toBeNull()
  })
})

describe('adminMessage', () => {
  it('maps known codes only', () => {
    expect(adminMessage('granted')).toBe('Plus regalado.')
    expect(adminMessage('<script>')).toBeNull()
    expect(adminMessage(undefined)).toBeNull()
    expect(ADMIN_MESSAGES.audit_failed).toBe('La acción se hizo, pero no se pudo registrar.')
  })
})
