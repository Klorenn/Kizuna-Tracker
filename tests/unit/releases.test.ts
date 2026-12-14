import { describe, expect, it } from 'vitest'
import { RELEASES, compareVersions, latestRelease, parseVersion, releaseDateLabel } from '@/lib/releases'

describe('novedades', () => {
  it('cada entrada tiene versión, fecha, título y al menos un cambio', () => {
    for (const r of RELEASES) {
      expect(parseVersion(r.version), r.version).not.toBeNull()
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(r.title.trim().length).toBeGreaterThan(0)
      expect(r.changes.length).toBeGreaterThan(0)
      for (const c of r.changes) expect(c.text.trim().length).toBeGreaterThan(0)
    }
  })

  it('van de la más nueva a la más vieja, sin versiones repetidas', () => {
    for (let i = 1; i < RELEASES.length; i++) {
      expect(compareVersions(RELEASES[i - 1].version, RELEASES[i].version), RELEASES[i - 1].version).toBeGreaterThan(0)
      expect(RELEASES[i - 1].date >= RELEASES[i].date, RELEASES[i - 1].version).toBe(true)
    }
    expect(latestRelease()).toBe(RELEASES[0])
  })

  it('un mini cambio solo sube el último número; una versión deja el último en 0', () => {
    for (const r of RELEASES) {
      const patch = parseVersion(r.version)![2]
      if (r.kind === 'version') expect(patch, r.version).toBe(0)
      else expect(patch, r.version).toBeGreaterThan(0)
    }
  })

  it('compara versiones por número, no por texto', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0)
    expect(compareVersions('1.2.0', '1.2.1')).toBeLessThan(0)
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0)
    expect(parseVersion('1.2')).toBeNull()
  })

  it('muestra la fecha sin que la zona horaria la mueva', () => {
    expect(releaseDateLabel('2026-12-14')).toMatch(/^14 dic\.? 2026$/)
  })
})
