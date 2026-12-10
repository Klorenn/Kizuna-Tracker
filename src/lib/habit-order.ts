export type OrderItem = { id: string; name: string }

/** The list after moving `id` one place `dir`; the same array when it cannot move. */
export function moveInList<T extends { id: string }>(items: T[], id: string, dir: 'up' | 'down'): T[] {
  const at = items.findIndex((i) => i.id === id)
  const to = dir === 'up' ? at - 1 : at + 1
  if (at < 0 || to < 0 || to >= items.length) return items
  const next = [...items]
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}

/** "Correr ahora va en el lugar 1 de 3.": the live-region line after a move. */
export function movedAnnouncement(items: OrderItem[], id: string): string {
  const at = items.findIndex((i) => i.id === id)
  return at < 0 ? '' : `${items[at].name} ahora va en el lugar ${at + 1} de ${items.length}.`
}

/**
 * Which button of the moved row keeps focus: the pressed one, unless the move took the row to that end
 * (Subir on the new first row, Bajar on the new last one), then its sibling, which can still act.
 */
export function focusAfterMove(items: { id: string }[], id: string, dir: 'up' | 'down'): 'up' | 'down' {
  if (items.length < 2) return dir
  const at = items.findIndex((i) => i.id === id)
  const to = Math.min(Math.max(dir === 'up' ? at - 1 : at + 1, 0), items.length - 1)
  if (dir === 'up' && to === 0) return 'down'
  if (dir === 'down' && to === items.length - 1) return 'up'
  return dir
}
