import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/(auth)/login/actions', () => ({ signOut: vi.fn(async () => undefined) }))
vi.mock('@/lib/push-client', () => ({ cleanupOnSignOut: vi.fn(async () => undefined) }))
vi.mock('@/lib/pomodoro-store', () => ({ clearPomodoroStorage: vi.fn() }))

const { SignOutButton } = await import('@/components/SignOutButton')

describe('SignOutButton', () => {
  it('row variant is a real submit button inside its form (the tap must submit)', () => {
    const html = renderToStaticMarkup(createElement(SignOutButton, { variant: 'row', userId: 'u1' }))
    expect(html).toContain('<form')
    expect(html).toContain('type="submit"')
    expect(html).toContain('Cerrar sesión')
    expect(html).not.toContain('disabled=""')
  })

  it('button variant renders the same labeled submit, enabled', () => {
    const html = renderToStaticMarkup(createElement(SignOutButton, { userId: 'u1' }))
    expect(html).toContain('type="submit"')
    expect(html).toContain('Cerrar sesión')
    expect(html).not.toContain('disabled=""')
  })
})
