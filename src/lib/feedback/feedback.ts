export type FeedbackKind = 'bug' | 'idea'
export type FeedbackStatus = 'nuevo' | 'visto' | 'hecho' | 'descartado'

export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  bug: 'Problema',
  idea: 'Idea',
}

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  nuevo: 'Nuevo',
  visto: 'Visto',
  hecho: 'Hecho',
  descartado: 'Descartado',
}

export type ReportTab = 'pendientes' | 'solucionados'

const FEEDBACK_KINDS = Object.keys(FEEDBACK_KIND_LABEL) as FeedbackKind[]
const FEEDBACK_STATUSES = Object.keys(FEEDBACK_STATUS_LABEL) as FeedbackStatus[]

const BODY_MIN = 10
const BODY_MAX = 2000

export function parseFeedbackInput(
  kind: unknown,
  body: unknown,
): { ok: true; kind: FeedbackKind; body: string } | { ok: false; error: string } {
  if (!FEEDBACK_KINDS.includes(kind as FeedbackKind)) {
    return { ok: false, error: 'Elige si es un problema o una idea.' }
  }
  const trimmed = typeof body === 'string' ? body.trim() : ''
  if (trimmed.length < BODY_MIN) {
    return { ok: false, error: 'Escribe al menos 10 caracteres.' }
  }
  if (trimmed.length > BODY_MAX) {
    return { ok: false, error: 'Máximo 2000 caracteres.' }
  }
  return { ok: true, kind: kind as FeedbackKind, body: trimmed }
}

export function isFeedbackStatus(v: unknown): v is FeedbackStatus {
  return FEEDBACK_STATUSES.includes(v as FeedbackStatus)
}

export function feedbackErrorMessage(dbMessage: string | undefined): string {
  if (dbMessage?.includes('feedback_rate_limited')) {
    return 'Llegaste al límite de envíos por hoy. Inténtalo mañana.'
  }
  return 'No pudimos enviarlo. Inténtalo de nuevo.'
}

function firstValue(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v
}

export function parseReportFilters(sp: Record<string, string | string[] | undefined>): {
  kind: FeedbackKind | null
  status: FeedbackStatus | null
  tab: ReportTab
} {
  const kind = firstValue(sp.kind)
  const status = firstValue(sp.status)
  return {
    tab: firstValue(sp.tab) === 'solucionados' ? 'solucionados' : 'pendientes',
    kind: FEEDBACK_KINDS.includes(kind as FeedbackKind) ? (kind as FeedbackKind) : null,
    status: isFeedbackStatus(status) ? status : null,
  }
}
