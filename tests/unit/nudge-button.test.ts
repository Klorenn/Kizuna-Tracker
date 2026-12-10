import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/(app)/amigos/social-actions', () => ({ nudgeFriend: vi.fn() }))
const { NudgeButton } = await import('@/components/friends/NudgeButton')

const render = (state: 'available' | 'sent' | 'none') =>
  renderToStaticMarkup(createElement(NudgeButton, { friendId: 'f1', firstName: 'Ana', initial: state }))

describe('NudgeButton', () => {
  it('available: an enabled "Darle un empujón"', () => {
    const html = render('available')
    expect(html).toContain('Darle un empujón')
    expect(html).not.toContain('disabled=""')
  })

  it('sent: disabled with "Ya le diste un empujón hoy"', () => {
    const html = render('sent')
    expect(html).toContain('Ya le diste un empujón hoy')
    expect(html).toContain('disabled=""')
  })

  it('nothing pending: no button at all', () => {
    expect(render('none')).toBe('')
  })
})

describe('nudgeStateOf', async () => {
  const { nudgeStateOf } = await import('@/lib/nudge')
  it('trusts only the three known answers of nudge_state', () => {
    expect(nudgeStateOf('available')).toBe('available')
    expect(nudgeStateOf('sent')).toBe('sent')
    expect(nudgeStateOf('none')).toBe('none')
    expect(nudgeStateOf(null)).toBe('none')
    expect(nudgeStateOf('x')).toBe('none')
  })
})
