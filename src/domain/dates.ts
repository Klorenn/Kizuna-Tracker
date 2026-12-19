import { TZDate } from '@date-fns/tz'
import { addDays as addDaysFns, format, startOfWeek, type Locale } from 'date-fns'
import type { LocalDate } from './types'

const FMT = 'yyyy-MM-dd'

function parse(d: LocalDate): TZDate {
  const [y, m, day] = d.split('-').map(Number)
  return new TZDate(y, m - 1, day, 'UTC')
}

/** Monday of the week containing `d`. */
export function weekStart(d: LocalDate): LocalDate {
  return format(startOfWeek(parse(d), { weekStartsOn: 1 }), FMT)
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return format(addDaysFns(parse(d), n), FMT)
}

/**
 * True for a named IANA zone this runtime can compute dates in ("Asia/Kolkata", "Etc/UTC", "UTC").
 * Built by constructing Intl.DateTimeFormat, not by looking it up in Intl.supportedValuesOf: Node's
 * list is canonical-only and leaves out valid aliases like "Asia/Kolkata" and "Etc/UTC".
 * Offsets ("+05:30") are rejected: the DB checks pg_timezone_names, which has no offsets.
 * Android WebView reports "Etc/Unknown" when it can't map the host zone; that's rejected too.
 */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return false
  if (!/^[A-Za-z]/.test(tz)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return !Number.isNaN(new TZDate(0, tz).getTime())
  } catch {
    return false
  }
}

/** `tz` when it's a valid zone (see isValidTimeZone), else 'UTC'. Never throws. */
export function safeTimeZone(tz: unknown): string {
  return isValidTimeZone(tz) ? tz : 'UTC'
}

/** The device's IANA zone, or 'UTC' when the runtime can't report a usable one. Never throws. */
export function deviceTimeZone(): string {
  try {
    return safeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  } catch {
    return 'UTC'
  }
}

/** Instant in a usable zone. A bad zone or an Invalid Date never throws: UTC, or now, instead. */
export function zonedInstant(instant: Date, tz: string): TZDate {
  const when = Number.isNaN(instant.getTime()) ? new Date() : instant
  return new TZDate(when, safeTimeZone(tz))
}

export function localDate(instant: Date, tz: string): LocalDate {
  return format(zonedInstant(instant, tz), FMT)
}

/** date-fns format in the profile zone. Same fallbacks as localDate. */
export function formatInZone(instant: Date, tz: string, pattern: string, options?: { locale?: Locale }): string {
  return format(zonedInstant(instant, tz), pattern, options)
}
