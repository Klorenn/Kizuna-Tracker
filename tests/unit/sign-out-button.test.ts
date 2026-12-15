import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/(auth)/login/actions', () => ({ signOut: vi.fn(async () => undefined) }))
vi.mock('@/lib/push-client', () => ({ cleanupOnSignOut: vi.fn(async () => undefined) }))
vi.mock('@/lib/pomodoro-store', () => ({ clearPomodoroStorage: vi.fn() }))

const { SignOutButton, SIGN_OUT_CONFIRM_BODY, SIGN_OUT_CONFIRM_TITLE } = await import('@/components/SignOutButton')

describe('SignOutButton', () => {
  it('row variant opens confirm: a button, not a form submit that signs out on the first tap', () => {
    const html = renderToStaticMarkup(createElement(SignOutButton, { variant: 'row', userId: 'u1' }))
    expect(html).not.toContain('<form')
    expect(html).toContain('type="button"')
    expect(html).toContain('Cerrar sesión')
    expect(html).not.toContain('disabled=""')
  })

  it('button variant is the same: labeled button that asks before signing out', () => {
    const html = renderToStaticMarkup(createElement(SignOutButton, { userId: 'u1' }))
    expect(html).toContain('type="button"')
    expect(html).toContain('Cerrar sesión')
    expect(html).not.toContain('disabled=""')
  })

  it('confirm copy says what stops on this device (notifications) and is short', () => {
    expect(SIGN_OUT_CONFIRM_TITLE).toBe('¿Cerrar sesión?')
    expect(SIGN_OUT_CONFIRM_BODY).toMatch(/notificaciones de hábitos/i)
    expect(SIGN_OUT_CONFIRM_BODY.length).toBeLessThan(160)
  })
})
