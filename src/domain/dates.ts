import { TZDate } from '@date-fns/tz'
import { addDays as addDaysFns, format, startOfWeek } from 'date-fns'
import type { LocalDate } from './types'

const FMT = 'yyyy-MM-dd'

function parse(d: LocalDate): TZDate {
  const [y, m, day] = d.split('-').map(Number)
  return new TZDate(y, m - 1, day, 'UTC')
}

export function localDate(instant: Date, tz: string): LocalDate {
  return format(new TZDate(instant, tz), FMT)
}

/** Monday of the week containing `d`. */
export function weekStart(d: LocalDate): LocalDate {
  return format(startOfWeek(parse(d), { weekStartsOn: 1 }), FMT)
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return format(addDaysFns(parse(d), n), FMT)
}

/**
 * `tz` when it's a zone this runtime can actually compute dates in, else 'UTC'.
 * Android WebView reports 'Etc/Unknown' when it can't map the host zone; TZDate then
 * yields NaN and `format` throws "Invalid time value".
 */
export function safeTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || tz === '') return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return Number.isNaN(new TZDate(0, tz).getTime()) ? 'UTC' : tz
  } catch {
    return 'UTC'
  }
}

/** The device's IANA zone, or 'UTC' when the runtime can't report a usable one. Never throws. */
export function deviceTimeZone(): string {
  try {
    return safeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  } catch {
    return 'UTC'
  }
}
