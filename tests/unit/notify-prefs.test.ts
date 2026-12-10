import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { parseNotifyPref } from '@/lib/notify-prefs'

vi.mock('@/app/(app)/perfil/actions', () => ({ setNotifyPref: vi.fn(), setTimezone: vi.fn(), updateSettings: vi.fn() }))
vi.mock('@/app/(app)/perfil/avatar-actions', () => ({ removeAvatar: vi.fn(), setAvatarPreset: vi.fn() }))
vi.mock('@/app/theme-actions', () => ({ setTheme: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
const { NotifyPrefSwitches, ReminderSwitch } = await import('@/app/(app)/perfil/ajustes/NotifyPrefSwitches')
const { notifyPrefColumn } = await import('@/lib/notify-prefs')

describe('notify prefs', () => {
  it('accepts only the known kinds', () => {
    expect(parseNotifyPref('social')).toBe('social')
    expect(parseNotifyPref('notify_social')).toBeNull()
    expect(parseNotifyPref('streak_risk')).toBe('streak_risk')
    expect(parseNotifyPref('weekly_summary')).toBe('weekly_summary')
    expect(parseNotifyPref('reminder')).toBe('reminder')
    expect(parseNotifyPref('notify_reminder')).toBeNull()
    expect(parseNotifyPref('notify_streak_risk; drop')).toBeNull()
    expect(parseNotifyPref(undefined)).toBeNull()
  })
})

describe('NotifyPrefSwitches', () => {
  const html = renderToStaticMarkup(createElement(NotifyPrefSwitches, { streakRisk: true, weeklySummary: false, social: true }))
  it('renders three labelled switches with their state', () => {
    expect(html.match(/role="switch"/g)).toHaveLength(3)
    expect(html).toContain('aria-label="Aviso de racha en peligro"')
    expect(html).toContain('aria-label="Resumen semanal"')
    expect(html).toContain('aria-label="Reacciones y empujones"')
    expect(html.match(/aria-checked="true"/g)).toHaveLength(2)
    expect(html.match(/aria-checked="false"/g)).toHaveLength(1)
  })
})

describe('notifyPrefColumn', () => {
  it('maps each kind to its own profiles column', () => {
    expect(notifyPrefColumn('streak_risk')).toBe('notify_streak_risk')
    expect(notifyPrefColumn('weekly_summary')).toBe('notify_weekly_summary')
    expect(notifyPrefColumn('reminder')).toBe('notify_reminder')
    expect(notifyPrefColumn('social')).toBe('notify_social')
  })
})

describe('ReminderSwitch', () => {
  it('renders the daily reminder switch with its state', () => {
    const on = renderToStaticMarkup(createElement(ReminderSwitch, { initial: true }))
    expect(on).toContain('aria-label="Recordatorio diario"')
    expect(on).toContain('aria-checked="true"')
    const off = renderToStaticMarkup(createElement(ReminderSwitch, { initial: false }))
    expect(off).toContain('aria-checked="false"')
  })
})

describe('PreferenceRows', async () => {
  const { PreferenceRows } = await import('@/components/SettingsRows')
  const base = {
    firstName: 'A',
    lastName: 'B',
    reminderTime: '20:00',
    timezone: 'America/Santiago',
    theme: 'system' as never,
    color: 'blue' as never,
    tzLock: { locked: false } as never,
  }
  it('puts the daily reminder switch next to the reminder time', () => {
    const html = renderToStaticMarkup(createElement(PreferenceRows, { ...base, reminderOn: true }))
    expect(html).toContain('aria-label="Recordatorio diario"')
    expect(html.indexOf('Recordatorio diario')).toBeLessThan(html.indexOf('Hora de recordatorio'))
  })
  it('hides the switch when the preference could not be read', () => {
    const html = renderToStaticMarkup(createElement(PreferenceRows, { ...base, reminderOn: null }))
    expect(html).not.toContain('Recordatorio diario')
  })
})
