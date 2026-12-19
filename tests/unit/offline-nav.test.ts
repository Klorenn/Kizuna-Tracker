import { describe, expect, it, vi } from 'vitest'
import {
  handleOfflineShellClick,
  handleOfflineTabClick,
  isShellOnline,
  offlineShellAssignUrl,
  shouldHardNavigateOffline,
} from '@/lib/offline-nav'

describe('shouldHardNavigateOffline', () => {
  it('is true only when offline', () => {
    expect(shouldHardNavigateOffline(false)).toBe(true)
    expect(shouldHardNavigateOffline(true)).toBe(false)
  })
})

describe('isShellOnline', () => {
  it('follows navigator.onLine when the native shell did not mark the phone offline', () => {
    expect(isShellOnline(true)).toBe(true)
    expect(isShellOnline(false)).toBe(false)
  })

  it('is offline when the native WebView marked the phone offline even if navigator.onLine is true', () => {
    const g = globalThis as { __KIZUNA_OFFLINE__?: boolean }
    g.__KIZUNA_OFFLINE__ = true
    try {
      expect(isShellOnline(true)).toBe(false)
    } finally {
      delete g.__KIZUNA_OFFLINE__
    }
  })
})

describe('offlineShellAssignUrl', () => {
  it('keeps hrefs without search', () => {
    expect(offlineShellAssignUrl('/resumen')).toBe('/resumen')
    expect(offlineShellAssignUrl('/mapa')).toBe('/mapa')
  })

  it('strips query on shell pathnames so the SW empty-search matcher can hit cache', () => {
    // Offline loses the query: person sees the default snapshot for that path.
    expect(offlineShellAssignUrl('/resumen?mes=2024-01')).toBe('/resumen')
    expect(offlineShellAssignUrl('/resumen?mes=2024-01&rango=12')).toBe('/resumen')
    expect(offlineShellAssignUrl('/grupos/g1?seccion=fondo')).toBe('/grupos/g1')
    expect(offlineShellAssignUrl('/retos/nuevo?reto=abc')).toBe('/retos/nuevo')
  })

  it('keeps query when pathname is not a shell path', () => {
    expect(offlineShellAssignUrl('/login?error=perfil')).toBe('/login?error=perfil')
    expect(offlineShellAssignUrl('/admin?x=1')).toBe('/admin?x=1')
  })
})

describe('handleOfflineShellClick', () => {
  it('online: leaves the Link alone (no preventDefault, no assign)', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineShellClick({ preventDefault }, '/amigos', true, assign)).toBe(false)
    expect(preventDefault).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })

  it('offline: preventDefault + location.assign(href) so the SW gets a document navigate', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineShellClick({ preventDefault }, '/perfil/ajustes', false, assign)).toBe(true)
    expect(preventDefault).toHaveBeenCalledOnce()
    expect(assign).toHaveBeenCalledExactlyOnceWith('/perfil/ajustes')
  })

  it('offline: hard-navigates deeper shells (mapa, hábito, reto)', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineShellClick({ preventDefault }, '/mapa', false, assign)).toBe(true)
    expect(assign).toHaveBeenCalledExactlyOnceWith('/mapa')
    assign.mockClear()
    preventDefault.mockClear()
    expect(handleOfflineShellClick({ preventDefault }, '/habitos/abc/editar', false, assign)).toBe(true)
    expect(assign).toHaveBeenCalledExactlyOnceWith('/habitos/abc/editar')
  })

  it('offline with query: assigns shell pathname without search', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineShellClick({ preventDefault }, '/resumen?mes=2024-06&rango=12', false, assign)).toBe(
      true,
    )
    expect(preventDefault).toHaveBeenCalledOnce()
    expect(assign).toHaveBeenCalledExactlyOnceWith('/resumen')
  })

  it('handleOfflineTabClick stays an alias of handleOfflineShellClick', () => {
    expect(handleOfflineTabClick).toBe(handleOfflineShellClick)
  })
})
