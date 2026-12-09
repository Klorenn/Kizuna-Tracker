import { describe, expect, it } from 'vitest'
import { formatUtc } from '@/lib/admin/format'

describe('formatUtc', () => {
  it('formats an ISO timestamp as UTC minutes', () => {
    expect(formatUtc('2026-12-09T14:05:33.000Z')).toBe('2026-12-09 14:05 UTC')
  })
  it('returns a dash for null or undefined', () => {
    expect(formatUtc(null)).toBe('—')
    expect(formatUtc(undefined)).toBe('—')
  })
})
