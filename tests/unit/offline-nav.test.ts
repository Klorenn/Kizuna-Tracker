import { describe, expect, it, vi } from 'vitest'
import { handleOfflineShellClick, handleOfflineTabClick, shouldHardNavigateOffline } from '@/lib/offline-nav'

describe('shouldHardNavigateOffline', () => {
  it('is true only when offline', () => {
    expect(shouldHardNavigateOffline(false)).toBe(true)
    expect(shouldHardNavigateOffline(true)).toBe(false)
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

  it('handleOfflineTabClick stays an alias of handleOfflineShellClick', () => {
    expect(handleOfflineTabClick).toBe(handleOfflineShellClick)
  })
})
