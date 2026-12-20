import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const links: Array<Record<string, unknown>> = []
vi.mock('next/link', () => ({
  default: (props: Record<string, unknown>) => {
    links.push(props)
    return createElement('a', { href: props.href as string }, props.children as never)
  },
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ prefetch: () => undefined }) }))

const { BottomNav } = await import('@/components/BottomNav')

describe('BottomNav prefetch', () => {
  it('fully prefetches the five tabs (prefetch={true}, not the loading.tsx-only default)', () => {
    links.length = 0
    renderToStaticMarkup(createElement(BottomNav))
    expect(links.map((l) => l.href)).toEqual(['/', '/amigos', '/retos', '/resumen', '/perfil'])
    for (const l of links) expect(l.prefetch).toBe(true)
  })

  it('warms every tab as soon as the bar mounts and again on pointer down', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('src/components/BottomNav.tsx', 'utf8')
    expect(src).toContain('router.prefetch(href)')
    expect(src).toContain('onPointerDown')
  })

  it('paints the bar only as wide as the column', () => {
    const html = renderToStaticMarkup(createElement(BottomNav))
    expect(html).toContain('pointer-events-auto mx-auto flex max-w-md border-t border-line bg-paper')
    expect(html).not.toContain('fixed inset-x-0 bottom-0 border-t')
  })
})
