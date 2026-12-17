import { describe, expect, it } from 'vitest'
import {
  FEEDBACK_KIND_LABEL,
  FEEDBACK_STATUS_LABEL,
  feedbackErrorMessage,
  isFeedbackStatus,
  parseFeedbackInput,
  parseReportFilters,
} from '@/lib/feedback/feedback'

describe('parseFeedbackInput', () => {
  it('recorta el cuerpo y acepta un tipo válido', () => {
    expect(parseFeedbackInput('bug', '  hola mundo!  ')).toEqual({ ok: true, kind: 'bug', body: 'hola mundo!' })
  })

  it('rechaza un cuerpo menor a 10 caracteres después de recortar', () => {
    expect(parseFeedbackInput('idea', '   corto   ')).toEqual({ ok: false, error: 'Escribe al menos 10 caracteres.' })
  })

  it('rechaza un cuerpo de más de 2000 caracteres', () => {
    expect(parseFeedbackInput('bug', 'x'.repeat(2001))).toEqual({ ok: false, error: 'Máximo 2000 caracteres.' })
  })

  it('rechaza un tipo desconocido', () => {
    expect(parseFeedbackInput('spam', 'x'.repeat(20))).toEqual({
      ok: false,
      error: 'Elige si es un problema o una idea.',
    })
  })
})

describe('isFeedbackStatus', () => {
  it('acepta solo estados conocidos', () => {
    expect(isFeedbackStatus('nuevo')).toBe(true)
    expect(isFeedbackStatus('borrado')).toBe(false)
  })
})

describe('feedbackErrorMessage', () => {
  it('mapea el límite de envíos del RPC', () => {
    expect(feedbackErrorMessage('ERROR: feedback_rate_limited (SQLSTATE P0001)')).toBe(
      'Llegaste al límite de envíos por hoy. Inténtalo mañana.',
    )
  })

  it('usa el mensaje genérico para cualquier otro error', () => {
    expect(feedbackErrorMessage('algo más')).toBe('No pudimos enviarlo. Inténtalo de nuevo.')
    expect(feedbackErrorMessage(undefined)).toBe('No pudimos enviarlo. Inténtalo de nuevo.')
  })
})

describe('parseReportFilters', () => {
  it('descarta valores inválidos y conserva los válidos', () => {
    expect(parseReportFilters({ kind: 'idea', status: 'x' })).toEqual({ kind: 'idea', status: null, tab: 'pendientes' })
  })

  it('toma el primer valor cuando llega un arreglo', () => {
    expect(parseReportFilters({ kind: ['bug', 'idea'], status: ['hecho'] })).toEqual({ kind: 'bug', status: 'hecho', tab: 'pendientes' })
  })

  it('devuelve nulls cuando no hay filtros', () => {
    expect(parseReportFilters({})).toEqual({ kind: null, status: null, tab: 'pendientes' })
  })
})

describe('etiquetas', () => {
  it('tienen las etiquetas en español', () => {
    expect(FEEDBACK_KIND_LABEL).toEqual({ bug: 'Problema', idea: 'Idea' })
    expect(FEEDBACK_STATUS_LABEL).toEqual({ nuevo: 'Nuevo', visto: 'Visto', hecho: 'Hecho', descartado: 'Descartado' })
  })
})
