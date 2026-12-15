import { describe, expect, it, vi } from 'vitest'
import { handleOfflineTabClick, shouldHardNavigateOffline } from '@/lib/offline-nav'

describe('shouldHardNavigateOffline', () => {
  it('is true only when offline', () => {
    expect(shouldHardNavigateOffline(false)).toBe(true)
    expect(shouldHardNavigateOffline(true)).toBe(false)
  })
})

describe('handleOfflineTabClick', () => {
  it('online: leaves the Link alone (no preventDefault, no assign)', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineTabClick({ preventDefault }, '/amigos', true, assign)).toBe(false)
    expect(preventDefault).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })

  it('offline: preventDefault + location.assign(href) so the SW gets a document navigate', () => {
    const preventDefault = vi.fn()
    const assign = vi.fn()
    expect(handleOfflineTabClick({ preventDefault }, '/retos', false, assign)).toBe(true)
    expect(preventDefault).toHaveBeenCalledOnce()
    expect(assign).toHaveBeenCalledExactlyOnceWith('/retos')
  })
})
