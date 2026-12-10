import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/(app)/amigos/social-actions', () => ({ reactToCheckin: vi.fn() }))
const { ReactionBar } = await import('@/components/friends/ReactionBar')

describe('ReactionBar', () => {
  it('four toggle buttons, the viewer pick pressed, counts and who reacted', () => {
    const html = renderToStaticMarkup(
      createElement(ReactionBar, {
        checkinId: 'c1',
        initial: { counts: [{ emoji: '🔥', count: 2, names: ['Tú', 'Ana'] }], mine: '🔥' },
      }),
    )
    expect(html.match(/<button/g)).toHaveLength(4)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).toContain('aria-label="Reaccionar con 🔥. 🔥 2: Tú y Ana"')
    expect(html).toContain('aria-label="Reaccionar con 💪"')
    expect(html).toContain('Tú y Ana reaccionaron')
  })

  it('no reactions: buttons only, no counts line', () => {
    const html = renderToStaticMarkup(createElement(ReactionBar, { checkinId: 'c1', initial: { counts: [], mine: null } }))
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(4)
    expect(html).not.toContain('reaccion')
  })
})
