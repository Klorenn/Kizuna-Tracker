import { describe, expect, it } from 'vitest'
import {
  isCacheableShell,
  isOfflineHome,
  isOfflineShell,
  isStaticAsset,
  PRECACHE_GLOBS,
  SHELL_CACHE_MAX_ENTRIES,
  SHELL_CACHE_NAME,
  SHELL_PATHS,
} from '@/lib/sw-cache'

const req = (url: string, sameOrigin = true, destination = '', mode = 'cors') => ({
  url: new URL(url),
  sameOrigin,
  request: { destination, mode } as unknown as Request,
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
  it('lists bottom-nav tabs plus perfil/ajustes shell and uses kizuna-shell', () => {
    expect([...SHELL_PATHS]).toEqual([
      '/',
      '/amigos',
      '/retos',
      '/resumen',
      '/perfil',
      '/perfil/ajustes',
      '/perfil/ajustes/novedades',
      '/perfil/comentarios',
      '/legal/terminos',
      '/legal/privacidad',
    ])
    expect(SHELL_CACHE_NAME).toBe('kizuna-shell')
    expect(SHELL_CACHE_MAX_ENTRIES).toBe(SHELL_PATHS.length)
  })
})

describe('isOfflineShell (document navigations for the bottom-nav + perfil shell)', () => {
  it.each([
    '/',
    '/amigos',
    '/retos',
    '/resumen',
    '/perfil',
    '/perfil/ajustes',
    '/perfil/ajustes/novedades',
    '/perfil/comentarios',
    '/legal/terminos',
    '/legal/privacidad',
  ] as const)('matches navigate to %s with empty search', (path) => {
    expect(isOfflineShell(navigate(path))).toBe(true)
  })

  it('rejects RSC / query, non-navigate, unknown paths and cross-origin', () => {
    expect(isOfflineShell(navigate('/?_rsc=1'))).toBe(false)
    expect(isOfflineShell(navigate('/amigos?x=1'))).toBe(false)
    expect(isOfflineShell(navigate('/perfil/ajustes?x=1'))).toBe(false)
    expect(isOfflineShell(req('https://kizuna.app/', true, 'document', 'cors'))).toBe(false)
    expect(isOfflineShell(navigate('/mapa'))).toBe(false)
    expect(isOfflineShell(navigate('/amigos/x'))).toBe(false)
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
