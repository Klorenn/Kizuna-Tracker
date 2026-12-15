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
  'prisma',
  'ondas',
  'facetas',
  'horizonte',
  'circulo',
  'arco',
  'diagonal',
  'luna',
  'esquina',
  'franja',
  'niveles',
  'cintas',
  'burbujas',
  'eclipse',
  'ola',
  'fuji-rojo',
  'kajikazawa',
  'cascada',
  'lluvia',
  'hanabi',
  'asakusa',
  'momiji',
  'ciruelos',
  'aguacero',
  'nihonbashi',
  'suruga',
  'kanda',
  'kioto',
  'shohei',
  'yoshiwara',
  'foto',
] as const
export type Background = (typeof BACKGROUNDS)[number]

/** Free for everyone; the rest, and the own photo, need Kizuna Plus. */
export const FREE_BACKGROUNDS: readonly Background[] = ['liso', 'bruma', 'puntos', 'lineas', 'horizonte']

export const BACKGROUND_COOKIE = 'bg'
/** localStorage key of the own photo (a JPEG data URL). */
export const BACKGROUND_PHOTO_KEY = 'kizuna:bg-photo'
/**
 * Device mirror of the `bg` cookie. The native logout wipe clears every WebView cookie (including
 * `bg`), but leaves localStorage; this key lets the next visit put the preset (or "foto") back.
 */
export const BACKGROUND_PREF_KEY = 'kizuna:bg'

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
  'prisma': 'Prisma',
  'ondas': 'Ondas',
  'facetas': 'Facetas',
  'horizonte': 'Horizonte',
  'circulo': 'Círculo',
  'arco': 'Arco',
  'diagonal': 'Diagonal',
  'ola': 'La gran ola',
  'fuji-rojo': 'Fuji rojo',
  'kajikazawa': 'Kajikazawa',
  'cascada': 'Cascada',
  'lluvia': 'Lluvia',
  'hanabi': 'Hanabi',
  'asakusa': 'Asakusa',
  'momiji': 'Momiji',
  'ciruelos': 'Ciruelos',
  'luna': 'Luna',
  'esquina': 'Esquina',
  'franja': 'Franja',
  'niveles': 'Niveles',
  'cintas': 'Cintas',
  'burbujas': 'Burbujas',
  'eclipse': 'Eclipse',
  'aguacero': 'Aguacero',
  'nihonbashi': 'Nihonbashi',
  'suruga': 'Suruga',
  'kanda': 'Kanda',
  'kioto': 'Kioto',
  'shohei': 'Shōhei',
  'yoshiwara': 'Amanecer',
  foto: 'Tu foto',
}

export function parseBackground(raw: string | undefined | null): Background {
  return (BACKGROUNDS as readonly string[]).includes(raw ?? '') ? (raw as Background) : 'liso'
}

/** Writes the chosen background to this device so a cookie wipe (native logout) can restore it. */
export function rememberBackground(bg: Background): void {
  try {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(BACKGROUND_PREF_KEY, bg)
  } catch {
    // storage full or blocked: the cookie remains the source of truth until the next wipe
  }
}

/** The mirrored background on this device, or null when nothing usable is stored. */
export function readRememberedBackground(): Background | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(BACKGROUND_PREF_KEY)
    if (raw == null || raw === '') return null
    return (BACKGROUNDS as readonly string[]).includes(raw) ? (raw as Background) : null
  } catch {
    return null
  }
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
  'prisma': 'Prisma, manchas de varios colores',
  'ondas': 'Ondas, bandas curvas de color',
  'facetas': 'Facetas, cortes de color en ángulo',
  'horizonte': 'Horizonte, una línea y media página de color',
  'circulo': 'Círculo, un solo círculo grande',
  'arco': 'Arco, arcos en una esquina',
  'diagonal': 'Diagonal, la página partida en dos tonos',
  'ola': 'La gran ola de Kanagawa, grabado de Hokusai',
  'fuji-rojo': 'Fuji rojo, grabado de Hokusai',
  'kajikazawa': 'Kajikazawa, pescador frente al Fuji, grabado de Hokusai',
  'cascada': 'La cascada de Amida, grabado de Hokusai',
  'lluvia': 'Lluvia repentina sobre el puente, grabado de Hiroshige',
  'hanabi': 'Fuegos artificiales en Ryōgoku, grabado de Hiroshige',
  'asakusa': 'El templo de Asakusa bajo la nieve, grabado de Hiroshige',
  'momiji': 'Arces en Mama, grabado de Hiroshige',
  'ciruelos': 'El jardín de ciruelos de Kamata, grabado de Hiroshige',
  'luna': 'Luna, un aro fino',
  'esquina': 'Esquina, un cuarto de círculo abajo',
  'franja': 'Franja, una banda vertical',
  'niveles': 'Niveles, tres bandas al pie de la página',
  'cintas': 'Cintas, bandas diagonales de color',
  'burbujas': 'Burbujas, círculos de varios colores',
  'eclipse': 'Eclipse, dos discos que se cruzan',
  'aguacero': 'Aguacero sobre el puente de Nihonbashi, grabado de Hiroshige',
  'nihonbashi': 'Mañana en el puente de Nihonbashi, grabado de Hiroshige',
  'suruga': 'La calle Suruga, con el Fuji al fondo, grabado de Hiroshige',
  'kanda': 'El barrio de los tintoreros de Kanda, grabado de Hiroshige',
  'kioto': 'El gran puente de Sanjō, en Kioto, grabado de Hiroshige',
  'shohei': 'El puente Shōhei y el río Kanda, grabado de Hiroshige',
  'yoshiwara': 'La entrada de Yoshiwara al amanecer, grabado de Hiroshige',
  foto: 'Tu foto',
}

/**
 * How much of the background shows, as a percentage (the --bg-k variable on <html>, see
 * backgroundVars). Up to FREE_BACKGROUND_LEVEL is free; above it needs Kizuna Plus.
 */
export const BACKGROUND_LEVELS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const
export type BackgroundLevel = (typeof BACKGROUND_LEVELS)[number]
export const DEFAULT_BACKGROUND_LEVEL: BackgroundLevel = 80
export const FREE_BACKGROUND_LEVEL: BackgroundLevel = 80
export const BACKGROUND_STRENGTH_COOKIE = 'bg_strength'
/** Reads the cookie; the three words an earlier version stored map to the closest level. */
export function parseBackgroundLevel(raw: string | undefined | null): BackgroundLevel {
  if (raw === 'suave') return 50
  if (raw === 'normal') return 80
  if (raw === 'intenso') return 100
  const n = Number(raw)
  return raw != null && raw !== '' && (BACKGROUND_LEVELS as readonly number[]).includes(n)
    ? (n as BackgroundLevel)
    : DEFAULT_BACKGROUND_LEVEL
}
export function backgroundVars(level: BackgroundLevel): Record<'--bg-k', string> {
  return { '--bg-k': String(level / 100) }
}

/**
 * How see-through cards and buttons are, as a percentage (<html data-surface> plus the --glass-*
 * variables of surfaceVars). 0 is the normal opaque surface; anything above it needs Kizuna Plus.
 */
export const SURFACE_LEVELS = [0, 20, 40, 60, 80] as const
export type SurfaceLevel = (typeof SURFACE_LEVELS)[number]
export const SURFACE_COOKIE = 'surface'
export const SURFACE_LABEL: Readonly<Record<SurfaceLevel, string>> = {
  0: 'Sólidos',
  20: 'Poco',
  40: 'Medio',
  60: 'Bastante',
  80: 'Mucho',
}
/** Reads the cookie; the two words an earlier version stored still mean what they meant. */
export function parseSurfaceLevel(raw: string | undefined | null): SurfaceLevel {
  if (raw === 'cristal') return 40
  const n = Number(raw)
  return raw != null && raw !== '' && (SURFACE_LEVELS as readonly number[]).includes(n) ? (n as SurfaceLevel) : 0
}
/** <html data-surface>: the translucent rules in globals.css only apply to "cristal". */
export function surfaceAttr(level: SurfaceLevel): 'solida' | 'cristal' {
  return level > 0 ? 'cristal' : 'solida'
}
/**
 * How much of each surface's own colour is kept at a level: cards and secondary buttons follow it
 * fully, filled buttons and the bottom bar give way less so their labels stay readable.
 */
export function surfaceVars(level: SurfaceLevel): Record<'--glass-solid' | '--glass-accent' | '--glass-bar', string> {
  return {
    '--glass-solid': `${100 - level}%`,
    '--glass-accent': `${100 - level / 2}%`,
    '--glass-bar': `${Math.round(100 - level * 0.7)}%`,
  }
}

/** Same options as the theme cookie: one year, site-wide, lax, httpOnly, secure in production. */
export const backgroundCookieOptions = themeCookieOptions

/** Small enough for localStorage (about 5 MB per site, shared), with room to zoom in. */
export const BACKGROUND_PHOTO_COMPRESSION = {
  maxSizeMB: 0.5,
  maxWidthOrHeight: 1920,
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
/**
 * Woodblock prints painted from files in public/backgrounds (full size, and thumb/ for the tiles).
 * All are public domain, from The Metropolitan Museum of Art's Open Access collection.
 */
export const PRINT_BACKGROUNDS: readonly Background[] = ['ola', 'fuji-rojo', 'kajikazawa', 'cascada', 'lluvia', 'hanabi', 'asakusa', 'momiji', 'ciruelos']
/** City views of old Japan (Edo and Kioto), prints too. */
export const CITY_BACKGROUNDS: readonly Background[] = ['aguacero', 'nihonbashi', 'suruga', 'kanda', 'kioto', 'shohei', 'yoshiwara']
export const PRINT_CREDIT = 'Grabados de Hokusai y Hiroshige, de dominio público. Imágenes: The Metropolitan Museum of Art, Open Access.'

/** Catalog sections only. Own photo is the separate "Subir" entry in the gallery sheet, not a tab. */
export const BACKGROUND_GROUPS: readonly { label: string; items: readonly Background[]; credit?: string }[] = [
  { label: 'Básicos', items: ['liso', 'bruma', 'puntos', 'lineas'] },
  { label: 'Minimalistas', items: ['horizonte', 'circulo', 'arco', 'diagonal', 'luna', 'esquina', 'franja', 'niveles'] },
  { label: 'Con color', items: ['aurora', 'atardecer', 'cuadros'] },
  { label: 'Abstractos', items: ['prisma', 'ondas', 'facetas', 'cintas', 'burbujas', 'eclipse'] },
  { label: 'Japoneses', items: ['olas', 'asanoha', 'shippo', 'sakura', 'asahi', 'fuji'] },
  { label: 'Grabados japoneses', items: PRINT_BACKGROUNDS, credit: PRINT_CREDIT },
  { label: 'Ciudades japonesas', items: CITY_BACKGROUNDS, credit: PRINT_CREDIT },
]

/** What to tell people before they pick a photo. */
export const BACKGROUND_PHOTO_HINT = 'Mejor una foto vertical de 1080 × 1920 px o más. Al elegirla la encuadras con los dedos.'

/** How the own photo is framed: where its focus sits (0 to 100 on each axis) and how far it is zoomed in. */
export type PhotoFrame = { x: number; y: number; zoom: number }
export const DEFAULT_PHOTO_FRAME: PhotoFrame = { x: 50, y: 50, zoom: 1 }
export const MAX_PHOTO_ZOOM = 3
/** localStorage key of the frame (JSON), next to the photo. */
export const BACKGROUND_PHOTO_FRAME_KEY = 'kizuna:bg-photo-frame'

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback

/** A stored frame, with anything missing or out of range brought back to a usable value. */
export function parsePhotoFrame(raw: string | null | undefined): PhotoFrame {
  let v: Partial<PhotoFrame> = {}
  try {
    const parsed: unknown = JSON.parse(raw ?? '')
    if (parsed && typeof parsed === 'object') v = parsed as Partial<PhotoFrame>
  } catch {
    // not JSON: the default frame
  }
  return {
    x: clamp(v.x, 0, 100, DEFAULT_PHOTO_FRAME.x),
    y: clamp(v.y, 0, 100, DEFAULT_PHOTO_FRAME.y),
    zoom: clamp(v.zoom, 1, MAX_PHOTO_ZOOM, DEFAULT_PHOTO_FRAME.zoom),
  }
}
