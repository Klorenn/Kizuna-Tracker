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
export const BACKGROUNDS = [
  'liso',
  'bruma',
  'puntos',
  'lineas',
  'aurora',
  'atardecer',
  'cuadros',
  'olas',
  'asanoha',
  'shippo',
  'sakura',
  'asahi',
  'fuji',
  'foto',
] as const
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
  olas: 'Seigaiha',
  asanoha: 'Asanoha',
  shippo: 'Shippō',
  sakura: 'Sakura',
  asahi: 'Asahi',
  fuji: 'Fuji',
  foto: 'Tu foto',
}

export function parseBackground(raw: string | undefined | null): Background {
  return (BACKGROUNDS as readonly string[]).includes(raw ?? '') ? (raw as Background) : 'liso'
}

export function isFreeBackground(bg: Background): boolean {
  return FREE_BACKGROUNDS.includes(bg)
}

/** What each one is, for people who cannot see the tile. */
export const BACKGROUND_NAME: Readonly<Record<Background, string>> = {
  liso: 'Liso, sin fondo',
  bruma: 'Bruma, degradado suave',
  puntos: 'Puntos',
  lineas: 'Líneas diagonales',
  aurora: 'Aurora, manchas de color',
  atardecer: 'Atardecer, degradado',
  cuadros: 'Cuadros',
  olas: 'Seigaiha, olas japonesas',
  asanoha: 'Asanoha, hojas de cáñamo',
  shippo: 'Shippō, círculos enlazados',
  sakura: 'Sakura, flores de cerezo',
  asahi: 'Asahi, sol naciente',
  fuji: 'Fuji, el monte bajo el sol',
  foto: 'Tu foto',
}

/**
 * How strong the background is painted (<html data-bg-strength>, --bg-k in globals.css).
 * `intenso` is the full colour and needs Kizuna Plus.
 */
export const BACKGROUND_STRENGTHS = ['suave', 'normal', 'intenso'] as const
export type BackgroundStrength = (typeof BACKGROUND_STRENGTHS)[number]
export const FREE_BACKGROUND_STRENGTHS: readonly BackgroundStrength[] = ['suave', 'normal']
export const BACKGROUND_STRENGTH_COOKIE = 'bg_strength'
export const BACKGROUND_STRENGTH_LABEL: Readonly<Record<BackgroundStrength, string>> = {
  suave: 'Suave',
  normal: 'Normal',
  intenso: 'Intenso',
}
export function parseBackgroundStrength(raw: string | undefined | null): BackgroundStrength {
  return (BACKGROUND_STRENGTHS as readonly string[]).includes(raw ?? '') ? (raw as BackgroundStrength) : 'normal'
}

/**
 * Cards and buttons (<html data-surface>): `solida` is the normal opaque surface, `cristal` lets the
 * background show through and needs Kizuna Plus.
 */
export const SURFACES = ['solida', 'cristal'] as const
export type Surface = (typeof SURFACES)[number]
export const FREE_SURFACES: readonly Surface[] = ['solida']
export const SURFACE_COOKIE = 'surface'
export const SURFACE_LABEL: Readonly<Record<Surface, string>> = { solida: 'Sólidos', cristal: 'Translúcidos' }
export function parseSurface(raw: string | undefined | null): Surface {
  return (SURFACES as readonly string[]).includes(raw ?? '') ? (raw as Surface) : 'solida'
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

/** The picker's sections, in order. Every background is in exactly one. */
export const BACKGROUND_GROUPS: readonly { label: string; items: readonly Background[] }[] = [
  { label: 'Básicos', items: ['liso', 'bruma', 'puntos', 'lineas'] },
  { label: 'Con color', items: ['aurora', 'atardecer', 'cuadros'] },
  { label: 'Japoneses', items: ['olas', 'asanoha', 'shippo', 'sakura', 'asahi', 'fuji'] },
  { label: 'Tuyo', items: ['foto'] },
]
