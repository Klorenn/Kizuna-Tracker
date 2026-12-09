import { describe, expect, it } from 'vitest'
import { isPublicPath } from '@/lib/supabase/public-paths'

describe('/api/play es público (verify usa bearer JWT, rtdn usa OIDC de Pub/Sub)', () => {
  it.each(['/api/play/rtdn', '/api/play/subscription/verify'])('%s', (p) => expect(isPublicPath(p)).toBe(true))
  it.each(['/api/playx', '/api/plays/rtdn', '/api/plus/export'])('%s no', (p) => expect(isPublicPath(p)).toBe(false))
})

describe('/beta es público (link para unirse a la prueba cerrada sin cuenta en Kizuna)', () => {
  it('/beta', () => expect(isPublicPath('/beta')).toBe(true))
  it.each(['/betas', '/bet'])('%s no', (p) => expect(isPublicPath(p)).toBe(false))
})

describe('/eliminar-cuenta es público (Google Play exige una URL de borrado sin sesión)', () => {
  it('/eliminar-cuenta', () => expect(isPublicPath('/eliminar-cuenta')).toBe(true))
  it.each(['/eliminar-cuentas', '/eliminar'])('%s no', (p) => expect(isPublicPath(p)).toBe(false))
})
