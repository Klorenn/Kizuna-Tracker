import { describe, expect, it } from 'vitest'
import {
  FAIL_OPEN_SETTINGS,
  activeAnnouncement,
  appGate,
  needsUserForGate,
  announcementDismissKey,
  maintenanceBlocks,
  parseSettingsForm,
  publicSettingsFrom,
  settingsChangeDetail,
  supabaseProjectHost,
  type PublicSettings,
} from '@/lib/app-settings'

const base: PublicSettings = {
  announcementText: null,
  announcementTone: 'info',
  announcementActive: false,
  maintenance: false,
  maintenanceMessage: null,
  signupsOpen: true,
  minAndroidVersion: null,
}

function form(o: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}

describe('publicSettingsFrom', () => {
  it('maps the rpc row', () => {
    expect(
      publicSettingsFrom({
        announcement_text: 'Hola',
        announcement_tone: 'warning',
        announcement_active: true,
        maintenance: true,
        maintenance_message: 'Volvemos pronto',
        signups_open: false,
        min_android_version: '1.1.5',
      }),
    ).toEqual({
      announcementText: 'Hola',
      announcementTone: 'warning',
      announcementActive: true,
      maintenance: true,
      maintenanceMessage: 'Volvemos pronto',
      signupsOpen: false,
      minAndroidVersion: '1.1.5',
    })
  })
  it('fails open on a missing or malformed row', () => {
    expect(publicSettingsFrom(null)).toEqual(FAIL_OPEN_SETTINGS)
    expect(publicSettingsFrom(undefined)).toEqual(FAIL_OPEN_SETTINGS)
    expect(publicSettingsFrom('x')).toEqual(FAIL_OPEN_SETTINGS)
    expect(FAIL_OPEN_SETTINGS).toEqual(base)
  })
  it('only trusts strict booleans and known tones', () => {
    expect(publicSettingsFrom({ maintenance: 'true', signups_open: 0, announcement_tone: 'danger' })).toEqual(base)
  })
  it('takes the first row when given an array', () => {
    expect(publicSettingsFrom([{ maintenance: true }]).maintenance).toBe(true)
    expect(publicSettingsFrom([])).toEqual(base)
  })
})

describe('activeAnnouncement', () => {
  it('needs active and text', () => {
    expect(activeAnnouncement(base)).toBeNull()
    expect(activeAnnouncement({ ...base, announcementText: 'Hola' })).toBeNull()
    expect(activeAnnouncement({ ...base, announcementActive: true })).toBeNull()
    expect(activeAnnouncement({ ...base, announcementActive: true, announcementText: 'Hola', announcementTone: 'warning' })).toEqual({
      text: 'Hola',
      tone: 'warning',
    })
  })
})

describe('maintenanceBlocks', () => {
  it('blocks non-admins only while on', () => {
    expect(maintenanceBlocks(base, false)).toBe(false)
    expect(maintenanceBlocks({ ...base, maintenance: true }, false)).toBe(true)
    expect(maintenanceBlocks({ ...base, maintenance: true }, true)).toBe(false)
  })
})

describe('announcementDismissKey', () => {
  it('is stable per text and changes with it', () => {
    expect(announcementDismissKey('Hola')).toBe(announcementDismissKey('Hola'))
    expect(announcementDismissKey('Hola')).not.toBe(announcementDismissKey('Hola!'))
    expect(announcementDismissKey('Hola')).toMatch(/^kizuna:aviso:[0-9a-z]+$/)
  })
})

describe('parseSettingsForm', () => {
  const ok = {
    announcementText: '  Nueva versión  ',
    announcementTone: 'warning',
    announcementActive: 'on',
    maintenanceMessage: '',
    signupsOpen: 'on',
    minAndroidVersion: '1.1.5',
  }
  it('parses a full form', () => {
    expect(parseSettingsForm(form(ok))).toEqual({
      ok: true,
      value: {
        announcementText: 'Nueva versión',
        announcementTone: 'warning',
        announcementActive: true,
        maintenance: false,
        maintenanceMessage: null,
        signupsOpen: true,
        minAndroidVersion: '1.1.5',
      },
    })
  })
  it('unchecked boxes are false, blank texts are null', () => {
    const r = parseSettingsForm(form({ announcementText: '', announcementTone: 'info', maintenanceMessage: ' ', minAndroidVersion: '' }))
    expect(r).toEqual({ ok: true, value: { ...base, signupsOpen: false } })
  })
  it('maintenance on needs the confirm step', () => {
    expect(parseSettingsForm(form({ ...ok, maintenance: 'on' }))).toEqual({ ok: false, code: 'confirm_needed' })
    const r = parseSettingsForm(form({ ...ok, maintenance: 'on', maintenanceMessage: 'Volvemos a las 18:00', confirm: 'on' }))
    expect(r.ok && r.value.maintenance).toBe(true)
  })
  it('maintenance already on saves without the confirm step', () => {
    const r = parseSettingsForm(form({ ...ok, maintenance: 'on' }), { maintenanceWasOn: true })
    expect(r.ok && r.value.maintenance).toBe(true)
  })
  it('refuses bad input', () => {
    expect(parseSettingsForm(form({ ...ok, announcementText: 'x'.repeat(201) }))).toEqual({ ok: false, code: 'invalid' })
    expect(parseSettingsForm(form({ ...ok, maintenanceMessage: 'x'.repeat(201) }))).toEqual({ ok: false, code: 'invalid' })
    expect(parseSettingsForm(form({ ...ok, announcementTone: 'danger' }))).toEqual({ ok: false, code: 'invalid' })
    expect(parseSettingsForm(form({ ...ok, minAndroidVersion: '1.2' }))).toEqual({ ok: false, code: 'invalid' })
    expect(parseSettingsForm(form({ ...ok, minAndroidVersion: 'v1.2.3' }))).toEqual({ ok: false, code: 'invalid' })
  })
  it('an active announcement needs text', () => {
    expect(parseSettingsForm(form({ ...ok, announcementText: '' }))).toEqual({ ok: false, code: 'announcement_empty' })
  })
  it('missing tone falls back to info', () => {
    const fd = form(ok)
    fd.delete('announcementTone')
    const r = parseSettingsForm(fd)
    expect(r.ok && r.value.announcementTone).toBe('info')
  })
})

describe('settingsChangeDetail', () => {
  it('is null when nothing changed', () => {
    expect(settingsChangeDetail(base, { ...base })).toBeNull()
  })
  it('lists what changed, in Spanish', () => {
    const d = settingsChangeDetail(base, {
      ...base,
      announcementActive: true,
      announcementText: 'Hola',
      maintenance: true,
      signupsOpen: false,
      minAndroidVersion: '1.1.5',
    })
    expect(d).toBe('Aviso: activado, texto · Mantenimiento: activado · Registros: cerrados · Android mín.: 1.1.5')
  })
  it('reports text-only edits and removals', () => {
    expect(settingsChangeDetail({ ...base, maintenanceMessage: 'a', minAndroidVersion: '1.0.0' }, { ...base, maintenanceMessage: 'b' })).toBe(
      'Mantenimiento: mensaje · Android mín.: ninguna',
    )
    expect(settingsChangeDetail(base, { ...base, announcementTone: 'warning' })).toBe('Aviso: tono')
  })
  it('stays within 200 chars', () => {
    const d = settingsChangeDetail(base, { ...base, announcementActive: true, announcementText: 'x', announcementTone: 'warning', maintenance: true, maintenanceMessage: 'y', signupsOpen: false, minAndroidVersion: '1234.1234.1234' })
    expect(d!.length).toBeLessThanOrEqual(200)
  })
})

describe('supabaseProjectHost', () => {
  it('returns the host only', () => {
    expect(supabaseProjectHost('https://abcd.supabase.co')).toBe('abcd.supabase.co')
    expect(supabaseProjectHost('http://127.0.0.1:54321')).toBe('127.0.0.1:54321')
    expect(supabaseProjectHost(null)).toBeNull()
    expect(supabaseProjectHost('not a url')).toBeNull()
  })
})

describe('appGate', () => {
  const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const on = { ...base, maintenance: true, maintenanceMessage: 'Volvemos pronto' }
  it('nothing on -> no block, no pill, no banner, no user lookup needed', () => {
    expect(appGate(base, null, ADMIN)).toEqual({ block: false, pill: false, announcement: null })
    expect(needsUserForGate(base)).toBe(false)
  })
  it('maintenance blocks visitors and non-admins', () => {
    expect(needsUserForGate(on)).toBe(true)
    expect(appGate(on, null, ADMIN).block).toBe(true)
    expect(appGate(on, '22222222-2222-4222-8222-222222222222', ADMIN).block).toBe(true)
  })
  it('admins pass with the pill, case-insensitively', () => {
    expect(appGate(on, ADMIN.toUpperCase(), ADMIN)).toEqual({ block: false, pill: true, announcement: null })
  })
  it('no allowlist -> nobody is admin', () => {
    expect(appGate(on, ADMIN, undefined).block).toBe(true)
  })
  it('carries the active announcement', () => {
    expect(appGate({ ...base, announcementActive: true, announcementText: 'Hola' }, null, ADMIN).announcement).toEqual({ text: 'Hola', tone: 'info' })
  })
})
