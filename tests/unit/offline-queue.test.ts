import { describe, expect, it } from 'vitest'
import { localDay, parseQueue, pendingDone, sendableAs, withEntry, type OfflineEntry } from '@/lib/offline-queue'
import { isCacheableHome, isOfflineHome } from '@/lib/sw-cache'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const e = (habitId: string, day: string, op: 'check' | 'undo'): OfflineEntry => ({ habitId, day, op })

describe('cola de marcas sin conexión', () => {
  it('la fecha local del dispositivo', () => {
    expect(localDay(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04')
  })

  it('descarta lo mal formado y los repetidos', () => {
    const raw = JSON.stringify([e(A, '2026-12-14', 'check'), e(A, '2026-12-14', 'undo'), { habitId: 'x', day: '2026-12-14', op: 'check' }, { habitId: B, day: 'hoy', op: 'check' }, { habitId: B, day: '2026-12-14', op: 'borrar' }, null])
    expect(parseQueue(raw)).toEqual([e(A, '2026-12-14', 'check')])
    expect(parseQueue('no json')).toEqual([])
    expect(parseQueue('{"a":1}')).toEqual([])
    expect(parseQueue(null)).toEqual([])
  })

  it('marcar y desmarcar el mismo hábito se anulan; repetir no duplica', () => {
    const one = withEntry([], e(A, '2026-12-14', 'check'))
    expect(one).toEqual([e(A, '2026-12-14', 'check')])
    expect(withEntry(one, e(A, '2026-12-14', 'check'))).toEqual(one)
    expect(withEntry(one, e(A, '2026-12-14', 'undo'))).toEqual([])
    expect(withEntry(one, e(B, '2026-12-14', 'check'))).toHaveLength(2)
    expect(withEntry(one, e(A, '2026-12-15', 'undo'))).toHaveLength(2)
  })

  it('la fila muestra el cambio que espera', () => {
    const q = [e(A, '2026-12-14', 'check'), e(B, '2026-12-14', 'undo')]
    expect(pendingDone(q, A, '2026-12-14')).toBe(true)
    expect(pendingDone(q, B, '2026-12-14')).toBe(false)
    expect(pendingDone(q, A, '2026-12-15')).toBeNull()
  })

  it('solo se puede enviar lo de hoy y lo de ayer', () => {
    expect(sendableAs(e(A, '2026-12-14', 'check'), '2026-12-14')).toBe('today')
    expect(sendableAs(e(A, '2026-12-13', 'check'), '2026-12-14')).toBe('yesterday')
    expect(sendableAs(e(A, '2026-11-30', 'check'), '2026-12-01')).toBe('yesterday')
    expect(sendableAs(e(A, '2026-12-12', 'check'), '2026-12-14')).toBeNull()
  })
})

describe('Hoy guardado para abrir sin conexión', () => {
  const req = (url: string, mode: string, sameOrigin = true) => ({ url: new URL(url), sameOrigin, request: { destination: 'document', mode } as unknown as Request })
  it('solo la página de Hoy, abierta como página', () => {
    expect(isOfflineHome(req('https://kizuna.app/', 'navigate'))).toBe(true)
    expect(isOfflineHome(req('https://kizuna.app/', 'cors'))).toBe(false)
    expect(isOfflineHome(req('https://kizuna.app/?_rsc=1', 'navigate'))).toBe(false)
    expect(isOfflineHome(req('https://kizuna.app/amigos', 'navigate'))).toBe(false)
    expect(isOfflineHome(req('https://kizuna.app/perfil', 'navigate'))).toBe(false)
    expect(isOfflineHome(req('https://otro.app/', 'navigate', false))).toBe(false)
  })
  it('nunca guarda una redirección al login, un error ni algo que no sea HTML', () => {
    const res = (status: number, redirected: boolean, type: string) => ({ status, redirected, headers: new Headers({ 'content-type': type }) })
    expect(isCacheableHome(res(200, false, 'text/html; charset=utf-8'))).toBe(true)
    expect(isCacheableHome(res(200, true, 'text/html'))).toBe(false)
    expect(isCacheableHome(res(500, false, 'text/html'))).toBe(false)
    expect(isCacheableHome(res(200, false, 'text/x-component'))).toBe(false)
  })
})
