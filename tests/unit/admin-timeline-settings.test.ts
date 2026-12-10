import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => createElement('a', { href: p.href as string }, p.children as never) }))

import { ActionTimeline } from '@/components/admin/summary'

describe('ActionTimeline update_settings', () => {
  it('shows the label and detail without "a @self"', () => {
    const html = renderToStaticMarkup(
      ActionTimeline({
        now: Date.parse('2026-12-09T12:00:00Z'),
        items: [{ id: '1', action: 'update_settings', created_at: '2026-12-09T11:00:00Z', detail: 'Registros: cerrados', target: { id: 'x', username: 'pau' } }],
      }),
    )
    expect(html).toContain('Cambió los ajustes')
    expect(html).toContain('Registros: cerrados')
    expect(html).not.toContain('@pau')
  })
})
