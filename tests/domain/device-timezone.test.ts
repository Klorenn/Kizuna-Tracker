import { afterEach, describe, expect, test, vi } from 'vitest'
import { deviceTimeZone, isValidTimeZone, localDate, safeTimeZone } from '@/domain/dates'

// Android WebView / Chromium report "Etc/Unknown" when ICU can't map the host zone.
// TZDate then yields NaN and date-fns `format` throws "RangeError: Invalid time value".
// localDate now falls back to UTC so a bad zone cannot crash Resumen or Hoy.
describe('device timezone', () => {
  afterEach(() => vi.restoreAllMocks())

  test('localDate on an unknown zone falls back to UTC instead of throwing', () => {
    expect(localDate(new Date('2026-12-18T15:00:00Z'), 'Etc/Unknown')).toBe('2026-12-18')
  })

  test.each([['Etc/Unknown'], [''], ['garbage/Zone'], [undefined], [null], [42]])(
    'safeTimeZone(%j) falls back to UTC',
    (tz) => {
      expect(safeTimeZone(tz)).toBe('UTC')
    },
  )

  test('safeTimeZone keeps a real IANA zone', () => {
    expect(safeTimeZone('America/Santiago')).toBe('America/Santiago')
  })

  test('deviceTimeZone survives a WebView that reports Etc/Unknown', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'Etc/Unknown',
    } as Intl.ResolvedDateTimeFormatOptions)
    const tz = deviceTimeZone()
    expect(tz).toBe('UTC')
    expect(() => localDate(new Date(), tz)).not.toThrow()
  })

  test('deviceTimeZone survives a WebView with no timeZone at all', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue(
      {} as Intl.ResolvedDateTimeFormatOptions,
    )
    expect(deviceTimeZone()).toBe('UTC')
  })

  test('deviceTimeZone survives Intl throwing', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(() => {
      throw new RangeError('boom')
    })
    expect(deviceTimeZone()).toBe('UTC')
  })

  test('deviceTimeZone returns the device zone when valid', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/Santiago',
    } as Intl.ResolvedDateTimeFormatOptions)
    expect(deviceTimeZone()).toBe('America/Santiago')
  })
})

describe('isValidTimeZone', () => {
  test.each(['Asia/Kolkata', 'Etc/UTC', 'UTC', 'America/Santiago'])('accepts %s', (tz) => {
    expect(isValidTimeZone(tz)).toBe(true)
  })
  test.each(['Etc/Unknown', 'garbage', '', '+05:30', 'GMT+05:30', undefined, 42, 'A'.repeat(65)])(
    'rejects %j',
    (tz) => {
      expect(isValidTimeZone(tz)).toBe(false)
    },
  )
  test('safeTimeZone keeps Asia/Kolkata and Etc/UTC, falls back on an offset', () => {
    expect(safeTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata')
    expect(safeTimeZone('Etc/UTC')).toBe('Etc/UTC')
    expect(safeTimeZone('+05:30')).toBe('UTC')
  })
})
