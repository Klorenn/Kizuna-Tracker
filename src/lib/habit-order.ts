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
