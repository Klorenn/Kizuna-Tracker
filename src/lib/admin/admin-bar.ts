/**
 * The "Ver panel de administración" strip an admin sees at the top of the app. Shown by default; the
 * admin can hide it (and bring it back from Ajustes > Administración). Per device, in a cookie, like
 * the theme. Only ever read after the server has checked the account is an admin.
 */
export const ADMIN_BAR_COOKIE = 'admin_bar'

export function adminBarVisible(raw: string | undefined | null): boolean {
  return raw !== 'hidden'
}
