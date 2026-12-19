import { describe, expect, it } from 'vitest'
import {
  isCacheableShell,
  isOfflineHome,
  isOfflineShell,
  isShellPathname,
  isStaticAsset,
  PRECACHE_GLOBS,
  SHELL_CACHE_MAX_ENTRIES,
  SHELL_CACHE_NAME,
  SHELL_DYNAMIC_CACHE_BUDGET,
  SHELL_PATHS,
} from '@/lib/sw-cache'

const req = (url: string, sameOrigin = true, destination = '', mode = 'cors', headers?: HeadersInit) => ({
  url: new URL(url),
  sameOrigin,
  request: { destination, mode, headers: new Headers(headers) } as unknown as Request,
})

const navigate = (path: string, sameOrigin = true) => req(`https://kizuna.app${path}`, sameOrigin, 'document', 'navigate')

describe('isStaticAsset (the only thing the service worker caches at runtime)', () => {
  it.each(['/_next/static/chunks/a.js', '/icons/icon-192.png', '/brand/cat-lift.gif', '/avatars/preset-1.webp'])('caches %s', (p) => {
    expect(isStaticAsset(req(`https://kizuna.app${p}`))).toBe(true)
  })
  it('caches same-origin fonts', () => {
    expect(isStaticAsset(req('https://kizuna.app/x.woff2', true, 'font'))).toBe(true)
  })
  it.each(['/', '/amigos', '/api/checkins/photo', '/_next/image?url=x', '/perfil?_rsc=1'])('never caches %s', (p) => {
    expect(isStaticAsset(req(`https://kizuna.app${p}`))).toBe(false)
  })
  it('never caches cross-origin (signed photo URLs, supabase)', () => {
    expect(isStaticAsset(req('https://abc.supabase.co/storage/v1/object/sign/proofs/x.jpg?token=1', false))).toBe(false)
    expect(isStaticAsset(req('https://abc.supabase.co/_next/static/x.js', false))).toBe(false)
  })
})

describe('PRECACHE_GLOBS (what the service worker downloads on install)', () => {
  it('is exactly the build output, the app icons and the avatar presets: no brand art, no public/**', () => {
    expect(PRECACHE_GLOBS).toEqual([
      '.next/static/**/*.{js,css,html,ico,apng,png,avif,jpg,jpeg,jfif,pjpeg,pjp,gif,svg,webp,json,webmanifest}',
      'public/icons/**/*',
      'public/avatars/**/*',
    ])
  })
})

describe('versioned brand urls', () => {
  it('still match the runtime cache when they carry the ?v= query (the query stays in the cache key)', () => {
    expect(isStaticAsset(req('https://kizuna.app/brand/cat-jump.gif?v=2'))).toBe(true)
  })
})

describe('SHELL_PATHS / SHELL_CACHE_NAME', () => {
  it('lists authenticated app shells + legal and bounds max entries to paths + dynamic budget', () => {
    expect(SHELL_PATHS).toContain('/')
    expect(SHELL_PATHS).toContain('/amigos')
    expect(SHELL_PATHS).toContain('/amigos/explorar')
    expect(SHELL_PATHS).toContain('/retos')
    expect(SHELL_PATHS).toContain('/retos/nuevo')
    expect(SHELL_PATHS).toContain('/retos/practica')
    expect(SHELL_PATHS).toContain('/resumen')
    expect(SHELL_PATHS).toContain('/resumen/gimnasio')
    expect(SHELL_PATHS).toContain('/perfil')
    expect(SHELL_PATHS).toContain('/perfil/ajustes')
    expect(SHELL_PATHS).toContain('/habitos/nuevo')
    expect(SHELL_PATHS).toContain('/habitos/archivados')
    expect(SHELL_PATHS).toContain('/habitos/rutinas')
    expect(SHELL_PATHS).toContain('/notificaciones')
    expect(SHELL_PATHS).toContain('/metas')
    expect(SHELL_PATHS).toContain('/mapa')
    expect(SHELL_PATHS).toContain('/deudas')
    expect(SHELL_PATHS).toContain('/libros')
    expect(SHELL_PATHS).toContain('/series')
    expect(SHELL_PATHS).toContain('/grupos')
    expect(SHELL_PATHS).toContain('/grupos/nuevo')
    expect(SHELL_PATHS).toContain('/grupos/explorar')
    expect(SHELL_PATHS).toContain('/legal/terminos')
    expect(SHELL_PATHS).toContain('/legal/privacidad')
    expect(SHELL_PATHS).not.toContain('/login')
    expect(SHELL_PATHS).not.toContain('/admin')
    expect(SHELL_CACHE_NAME).toBe('kizuna-shell')
    expect(SHELL_CACHE_MAX_ENTRIES).toBe(SHELL_PATHS.length + SHELL_DYNAMIC_CACHE_BUDGET)
  })
})

describe('isShellPathname', () => {
  it('matches exact shell paths and dynamic habit/reto/grupo/map shells', () => {
    expect(isShellPathname('/mapa')).toBe(true)
    expect(isShellPathname('/habitos/abc-123')).toBe(true)
    expect(isShellPathname('/habitos/abc-123/editar')).toBe(true)
    expect(isShellPathname('/retos/def-456')).toBe(true)
    expect(isShellPathname('/grupos/g1')).toBe(true)
    expect(isShellPathname('/grupos/g1/vista')).toBe(true)
    expect(isShellPathname('/mapa/viajes/t1')).toBe(true)
    expect(isShellPathname('/resumen/ejercicio/e1')).toBe(true)
    expect(isShellPathname('/resumen/cantidad/h1')).toBe(true)
    expect(isShellPathname('/resumen/gimnasio/pecho')).toBe(true)
    expect(isShellPathname('/@pau')).toBe(true)
    expect(isShellPathname('/u/pau')).toBe(true)
  })

  it('rejects auth, admin and unknown paths', () => {
    expect(isShellPathname('/login')).toBe(false)
    expect(isShellPathname('/registro')).toBe(false)
    expect(isShellPathname('/admin')).toBe(false)
    expect(isShellPathname('/api/checkins')).toBe(false)
    expect(isShellPathname('/habitos/abc/desconocido')).toBe(false)
  })
})

describe('isOfflineShell (document navigations for the authenticated shell)', () => {
  it.each([
    '/',
    '/amigos',
    '/amigos/explorar',
    '/retos',
    '/retos/nuevo',
    '/resumen',
    '/resumen/gimnasio',
    '/perfil',
    '/perfil/ajustes',
    '/perfil/ajustes/novedades',
    '/perfil/comentarios',
    '/habitos/nuevo',
    '/habitos/archivados',
    '/notificaciones',
    '/metas',
    '/mapa',
    '/deudas',
    '/grupos',
    '/legal/terminos',
    '/legal/privacidad',
    '/habitos/abc-123',
    '/habitos/abc-123/editar',
    '/retos/def-456',
    '/mapa/viajes/t1',
  ] as const)('matches navigate to %s with empty search', (path) => {
    expect(isOfflineShell(navigate(path))).toBe(true)
  })

  it('rejects RSC / query, non-navigate, unknown paths and cross-origin', () => {
    // Query must stay empty for the SW match; offline-nav strips ?mes=/?rango= etc. before hard-nav.
    expect(isOfflineShell(navigate('/?_rsc=1'))).toBe(false)
    expect(isOfflineShell(navigate('/amigos?x=1'))).toBe(false)
    expect(isOfflineShell(navigate('/resumen?mes=2024-01'))).toBe(false)
    expect(isOfflineShell(navigate('/perfil/ajustes?x=1'))).toBe(false)
    expect(isOfflineShell(req('https://kizuna.app/', true, 'document', 'cors'))).toBe(false)
    expect(isOfflineShell(req('https://kizuna.app/perfil', true, '', 'cors', { Accept: 'text/html' }))).toBe(true)
    expect(isOfflineShell(req('https://kizuna.app/perfil', true, '', 'cors', { Accept: 'text/html', RSC: '1' }))).toBe(false)
    expect(isOfflineShell(navigate('/login'))).toBe(false)
    expect(isOfflineShell(navigate('/admin'))).toBe(false)
    expect(isOfflineShell(navigate('/perfil/otro'))).toBe(false)
    expect(isOfflineShell(req('https://otro.app/', false, 'document', 'navigate'))).toBe(false)
  })

  it('isOfflineHome stays Hoy-only (subset of shell)', () => {
    expect(isOfflineHome(navigate('/'))).toBe(true)
    expect(isOfflineHome(navigate('/amigos'))).toBe(false)
    expect(isOfflineHome(navigate('/perfil'))).toBe(false)
  })
})

describe('isCacheableShell', () => {
  const res = (status: number, redirected: boolean, type: string) => ({
    status,
    redirected,
    headers: new Headers({ 'content-type': type }),
  })

  it('keeps only HTML 200 that did not redirect', () => {
    expect(isCacheableShell(res(200, false, 'text/html; charset=utf-8'))).toBe(true)
    expect(isCacheableShell(res(200, true, 'text/html'))).toBe(false)
    expect(isCacheableShell(res(500, false, 'text/html'))).toBe(false)
    expect(isCacheableShell(res(200, false, 'text/x-component'))).toBe(false)
  })
})
