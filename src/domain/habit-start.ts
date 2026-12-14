import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { addDays } from './dates'
import type { LocalDate } from './types'

/** A habit can wait at most a year (mirror: schedule_habit). */
export const MAX_START_DAYS = 365

/** The first and last day a habit can be set to start on: tomorrow to a year from today. */
export function startBounds(today: LocalDate): { min: LocalDate; max: LocalDate } {
  return { min: addDays(today, 1), max: addDays(today, MAX_START_DAYS) }
}

function isLocalDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Why a chosen start day cannot be used, or null. No day (null, undefined, "") means "starts today". */
export function startsOnError(startsOn: string | null | undefined, today: LocalDate): string | null {
  if (startsOn == null || startsOn === '') return null
  if (!isLocalDate(startsOn)) return 'Elige una fecha de inicio válida.'
  const { min, max } = startBounds(today)
  if (startsOn < min) return 'La fecha de inicio tiene que ser desde mañana. Para empezar hoy, déjala vacía.'
  if (startsOn > max) return 'La fecha de inicio puede ser hasta dentro de un año.'
  return null
}

/** "Empieza mañana", "Empieza el lun 21 dic", and with the year once it is not this one. */
export function startLabel(startsOn: LocalDate, today: LocalDate): string {
  if (startsOn <= today) return 'Empieza hoy'
  if (startsOn === addDays(today, 1)) return 'Empieza mañana'
  const [y, m, d] = startsOn.split('-').map(Number)
  const pattern = startsOn.slice(0, 4) === today.slice(0, 4) ? 'EEE d MMM' : 'EEE d MMM yyyy'
  return `Empieza el ${format(new TZDate(y, m - 1, d, 'UTC'), pattern, { locale: es })}`
}
