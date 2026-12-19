import { describe, expect, it } from 'vitest'
import { ADMIN_MESSAGES, adminMessage, canSuspend, grantDetail, grantErrorCode, parseGrant, parseSuspend } from '@/lib/admin/actions'

const ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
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
  it('accepts forever as no end date (months null)', () => {
    expect(parseGrant(fd({ userId: ID, months: 'forever', reason: 'amiga' }))).toEqual({ ok: true, userId: ID, months: null, reason: 'amiga' })
  })
  it('rejects bad reason and id', () => {
    expect(parseGrant(fd({ userId: ID, months: '1', reason: '  ' }))).toEqual({ ok: false })
    expect(parseGrant(fd({ userId: ID, months: '1', reason: 'a'.repeat(121) }))).toEqual({ ok: false })
    expect(parseGrant(fd({ userId: 'x', months: '1', reason: 'a' }))).toEqual({ ok: false })
  })
})

describe('id canonicalization', () => {
  it('lowercases ids at parse time', () => {
    expect(parseGrant(fd({ userId: ID.toUpperCase(), months: '1', reason: 'a' }))).toMatchObject({ userId: ID })
    expect(parseSuspend(fd({ userId: ID.toUpperCase(), reason: 'a' }))).toMatchObject({ userId: ID })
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
    expect(canSuspend(A, A.toUpperCase(), A)).toBe('self')
    expect(canSuspend(A, B.toUpperCase(), `${A},${B}`)).toBe('target_admin')
    expect(canSuspend(A, B, `${A},${B.toUpperCase()}`)).toBe('target_admin')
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

describe('habit deletion codes', () => {
  it('has copy for the habit delete outcomes', () => {
    expect(adminMessage('habit_deleted')).toBe('Hábito eliminado.')
    expect(adminMessage('habit_in_use')).toBe('Ese hábito está en un reto o grupo activo: no se puede eliminar.')
  })
})

describe('check-in deletion codes', () => {
  it('says the habit is pending again', () => {
    expect(adminMessage('checkin_deleted')).toBe('Foto eliminada. El hábito queda pendiente.')
  })
})

describe('grant helpers', () => {
  it('describes the gift for the audit log', () => {
    expect(grantDetail(3, 'beta')).toBe('3 meses: beta')
    expect(grantDetail(1, 'beta')).toBe('1 mes: beta')
    expect(grantDetail(null, 'amiga')).toBe('Para siempre: amiga')
  })
  it('maps the forever-active refusal to its own code', () => {
    expect(grantErrorCode('plus_forever_active')).toBe('forever_active')
    expect(grantErrorCode('boom')).toBe('failed')
    expect(adminMessage('forever_active')).toMatch(/para siempre/i)
  })
})
