import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { focusAfterMove, movedAnnouncement, moveInList } from '@/lib/habit-order'

vi.mock('@/app/(app)/habitos/actions', () => ({ moveHabit: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
const { OrderableHabits } = await import('@/components/OrderableHabits')

const items = [
  { id: 'a', name: 'Leer' },
  { id: 'b', name: 'Correr' },
  { id: 'c', name: 'Agua' },
]

describe('moveInList', () => {
  it('swaps with the neighbor', () => {
    expect(moveInList(items, 'b', 'up').map((i) => i.id)).toEqual(['b', 'a', 'c'])
    expect(moveInList(items, 'b', 'down').map((i) => i.id)).toEqual(['a', 'c', 'b'])
  })

  it('is a no-op at the edges or for an unknown id', () => {
    expect(moveInList(items, 'a', 'up')).toBe(items)
    expect(moveInList(items, 'c', 'down')).toBe(items)
    expect(moveInList(items, 'z', 'up')).toBe(items)
  })
})

describe('movedAnnouncement', () => {
  it('tells screen readers where it landed', () => {
    expect(movedAnnouncement(moveInList(items, 'b', 'up'), 'b')).toBe('Correr ahora va en el lugar 1 de 3.')
  })
})

describe('OrderableHabits', () => {
  it('shows the rows and an "Ordenar" toggle, not pressed', () => {
    const html = renderToStaticMarkup(createElement(OrderableHabits, { items }, createElement('p', null, 'ROWS')))
    expect(html).toContain('ROWS')
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>.*Ordenar/)
  })

  it('a single habit has nothing to order', () => {
    const html = renderToStaticMarkup(createElement(OrderableHabits, { items: items.slice(0, 1) }, createElement('p', null, 'ROWS')))
    expect(html).not.toContain('Ordenar')
  })

  it('ordering mode: up/down buttons named after each habit, aria-disabled (never disabled) at the ends', () => {
    const html = renderToStaticMarkup(createElement(OrderableHabits, { items, initialOrdering: true }, createElement('p', null, 'ROWS')))
    expect(html).not.toContain('ROWS')
    expect(html).toContain('aria-label="Subir Correr"')
    expect(html).toContain('aria-label="Bajar Correr"')
    // a disabled button drops keyboard focus; aria-disabled keeps it where it is
    expect(html).not.toContain('disabled=""')
    expect(html).toMatch(/aria-label="Subir Leer"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Subir Leer"/)
    expect(html).toMatch(/aria-label="Bajar Agua"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Bajar Agua"/)
    expect(html).toMatch(/aria-label="Subir Correr"[^>]*aria-disabled="false"|aria-disabled="false"[^>]*aria-label="Subir Correr"/)
    expect(html).toContain('Listo')
  })
})

describe('focusAfterMove', () => {
  const list = [
    { id: 'a', name: 'Leer' },
    { id: 'b', name: 'Correr' },
    { id: 'c', name: 'Agua' },
    { id: 'd', name: 'Yoga' },
  ]
  it('keeps focus on the pressed button while it can still move', () => {
    expect(focusAfterMove(list, 'c', 'up')).toBe('up')
    expect(focusAfterMove(list, 'b', 'down')).toBe('down')
  })
  it('moves focus to the other button of the row once the pressed one reaches its end', () => {
    expect(focusAfterMove(list, 'b', 'up')).toBe('down')
    expect(focusAfterMove(list, 'd', 'down')).toBe('up')
  })
  it('a one-item list keeps the pressed button', () => {
    expect(focusAfterMove([{ id: 'a' }], 'a', 'up')).toBe('up')
  })
})
