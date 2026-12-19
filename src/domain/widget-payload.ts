export type WidgetKind = 'toggle' | 'open'
/** What the widget should offer on the right of an open habit. Null for a plain toggle. */
export type WidgetAction = 'foto' | 'medir' | 'cantidad' | 'abrir'

/** What the widget needs of a Hoy row (a structural subset of TodayRow). */
export type WidgetRowInput = {
  id: string
  name: string
  done: boolean
  logType: string
  items: readonly unknown[]
  requiresPhoto: boolean
  quantity: unknown | null
}

export type WidgetPayload = {
  v: 1
  date: string
  timeZone: string
  done: number
  total: number
  pending: number
  habits: { id: string; name: string; kind: WidgetKind; action: WidgetAction | null }[]
}

/** The widget MAY check in only a plain boolean habit: no log, steps, photo or quantity. Anything else opens the app. */
export function widgetKind(row: Pick<WidgetRowInput, 'logType' | 'items' | 'requiresPhoto' | 'quantity'>): WidgetKind {
  return row.logType === 'none' && row.items.length === 0 && !row.requiresPhoto && row.quantity === null ? 'toggle' : 'open'
}

/** Label for habits the widget cannot check in. Photo wins over the log type, same as Hoy. */
export function widgetAction(row: Pick<WidgetRowInput, 'logType' | 'items' | 'requiresPhoto' | 'quantity'>): WidgetAction | null {
  if (widgetKind(row) === 'toggle') return null
  if (row.requiresPhoto) return 'foto'
  if (row.logType === 'time') return 'medir'
  if (row.quantity !== null || row.logType === 'quantity') return 'cantidad'
  return 'abrir'
}

/** At most this many pending habits travel to the widget (it shows 4). */
export const MAX_WIDGET_HABITS = 8

export function buildWidgetPayload(
  view: { rows: readonly WidgetRowInput[]; doneCount: number; total: number },
  today: string,
  timeZone: string,
): WidgetPayload {
  return {
    v: 1,
    date: today,
    timeZone,
    done: view.doneCount,
    total: view.total,
    pending: view.total - view.doneCount,
    habits: view.rows
      .filter((r) => !r.done)
      .slice(0, MAX_WIDGET_HABITS)
      .map((r) => ({ id: r.id, name: r.name, kind: widgetKind(r), action: widgetAction(r) })),
  }
}
