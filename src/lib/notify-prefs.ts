export type NotifyPref = 'streak_risk' | 'weekly_summary' | 'reminder'

/** A kind from the client is never trusted into a column name. */
export function parseNotifyPref(v: unknown): NotifyPref | null {
  return v === 'streak_risk' || v === 'weekly_summary' || v === 'reminder' ? v : null
}

const COLUMNS = {
  streak_risk: 'notify_streak_risk',
  weekly_summary: 'notify_weekly_summary',
  reminder: 'notify_reminder',
} as const satisfies Record<NotifyPref, string>

/** The profiles column behind each opt-out. */
export function notifyPrefColumn(pref: NotifyPref): (typeof COLUMNS)[NotifyPref] {
  return COLUMNS[pref]
}

export type NotifyPrefs = { streakRisk: boolean; weeklySummary: boolean; reminder: boolean }
