import { themeCookieOptions } from './theme'

/**
 * Background preference (Ajustes > Preferencias > Fondo): the third look setting, next to theme and
 * colour. Like them it is per device and lives in an httpOnly cookie read on the server, so
 * <html data-bg> is right on the first paint. The patterns are CSS only (globals.css) and built from
 * the theme tokens, so each one follows the light/dark theme and the chosen colour.
 *
 * `foto` is the person's own photo. It never leaves the device: it is kept in localStorage
 * (BACKGROUND_PHOTO_KEY) and painted under a paper-coloured veil so text stays readable.
 */
export const BACKGROUNDS = ['liso', 'bruma', 'puntos', 'lineas', 'aurora', 'atardecer', 'cuadros', 'olas', 'foto'] as const
export type Background = (typeof BACKGROUNDS)[number]

/** Free for everyone; the rest, and the own photo, need Kizuna Plus. */
export const FREE_BACKGROUNDS: readonly Background[] = ['liso', 'bruma', 'puntos', 'lineas']

export const BACKGROUND_COOKIE = 'bg'
/** localStorage key of the own photo (a JPEG data URL). */
export const BACKGROUND_PHOTO_KEY = 'kizuna:bg-photo'

export const BACKGROUND_LABEL: Readonly<Record<Background, string>> = {
  liso: 'Liso',
  bruma: 'Bruma',
  puntos: 'Puntos',
  lineas: 'Líneas',
  aurora: 'Aurora',
  atardecer: 'Atardecer',
  cuadros: 'Cuadros',
  olas: 'Olas',
  foto: 'Tu foto',
}

export function parseBackground(raw: string | undefined | null): Background {
  return (BACKGROUNDS as readonly string[]).includes(raw ?? '') ? (raw as Background) : 'liso'
}

export function isFreeBackground(bg: Background): boolean {
  return FREE_BACKGROUNDS.includes(bg)
}

/** Same options as the theme cookie: one year, site-wide, lax, httpOnly, secure in production. */
export const backgroundCookieOptions = themeCookieOptions

/** Small enough for localStorage (about 5 MB per site, shared) and plenty under the veil. */
export const BACKGROUND_PHOTO_COMPRESSION = {
  maxSizeMB: 0.3,
  maxWidthOrHeight: 1440,
  useWebWorker: true,
  fileType: 'image/jpeg',
} as const

/** The CSS value the photo is painted with (see `--bg-photo` in globals.css). */
export function photoCssValue(dataUrl: string): string {
  return `url("${dataUrl}")`
}

/** Only an image data URL is ever painted: nothing else read back from storage reaches the CSS. */
export function isPhotoDataUrl(v: unknown): v is string {
  return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)
}
