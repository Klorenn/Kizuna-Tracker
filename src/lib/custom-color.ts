/**
 * Custom accent colour (Ajustes > Color > Personalizado, Kizuna Plus). The person picks any colour;
 * this derives the same eighteen palette variables every built-in colour defines in tokens.css
 * (`--pal-*`, light and dark), adjusted so text stays readable: the light accent carries white text
 * and is used as text on paper, the dark accent carries near-black text and is used as text on the
 * dark surface. The hue and, as far as contrast allows, the saturation are the person's own.
 *
 * The active colour lives in the CUSTOM_COLOR_COOKIE (a hex); saved ones in SAVED_COLORS_COOKIE.
 * Both are per device, like every other look setting.
 */
export const CUSTOM_COLOR = 'custom'
export const CUSTOM_COLOR_COOKIE = 'color_custom'
export const SAVED_COLORS_COOKIE = 'color_saved'
export const MAX_SAVED_COLORS = 8

const HEX = /^#[0-9a-f]{6}$/

/** A lower-case `#rrggbb`, or null for anything else. */
export function parseHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim().toLowerCase()
  return HEX.test(v) ? v : null
}

/** The saved colours from their cookie: valid, unique, at most MAX_SAVED_COLORS, order kept. */
export function parseSavedColors(raw: string | undefined | null): string[] {
  const out: string[] = []
  for (const part of (raw ?? '').split(',')) {
    const hex = parseHexColor(part)
    if (hex && !out.includes(hex)) out.push(hex)
    if (out.length === MAX_SAVED_COLORS) break
  }
  return out
}

/** Newest first; saving one already there moves it to the front. The oldest drops past the limit. */
export function withSavedColor(saved: readonly string[], hex: string): string[] {
  return [hex, ...saved.filter((c) => c !== hex)].slice(0, MAX_SAVED_COLORS)
}

type Hsl = { h: number; s: number; l: number }

function hexToRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l: l * 100 }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: s * 100, l: l * 100 }
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sat = Math.min(100, Math.max(0, s)) / 100
  const lig = Math.min(100, Math.max(0, l)) / 100
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const v = lig - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Moves the lightness one point at a time (down for `darker`) until it clears `ratio` against `against`. */
function untilContrast(c: Hsl, against: string, ratio: number, dir: 'darker' | 'lighter'): Hsl {
  let l = c.l
  const step = dir === 'darker' ? -1 : 1
  while (l > 0 && l < 100 && contrast(hslToHex({ ...c, l }), against) < ratio) l += step
  return { ...c, l: Math.min(100, Math.max(0, l)) }
}

// mirrors of tokens.css (meta: the values the derived colours must stay readable against)
const WHITE = '#ffffff'
const DARK_ON_ACCENT = '#0f0f10'
const DARK_SURFACE = '#161618'
const HEAT_EMPTY = '#f1f1f0'
const DARK_HEAT_EMPTY = '#232327'

export const PALETTE_VARS = [
  '--pal-accent',
  '--pal-accent-hover',
  '--pal-accent2',
  '--pal-accent2-hover',
  '--pal-accent-soft',
  '--pal-heat-1',
  '--pal-heat-2',
  '--pal-heat-3',
  '--pal-heat-4',
  '--pal-dark-accent',
  '--pal-dark-accent-hover',
  '--pal-dark-accent2',
  '--pal-dark-accent2-hover',
  '--pal-dark-accent-soft',
  '--pal-dark-heat-1',
  '--pal-dark-heat-2',
  '--pal-dark-heat-3',
  '--pal-dark-heat-4',
] as const
export type PaletteVar = (typeof PALETTE_VARS)[number]

/** The eighteen `--pal-*` variables for a custom colour (see the file comment for the contrast rules). */
export function paletteFrom(hex: string): Record<PaletteVar, string> {
  const base = hexToHsl(hex)
  const h = base.h
  const s = base.s

  // light: white text on it (4.5) and itself as text on the paper, a touch darker than white (hence 4.8)
  const accent = untilContrast({ h, s, l: Math.min(base.l, 52) }, WHITE, 4.8, 'darker')
  const accentHover = { ...accent, l: Math.max(0, accent.l - 6) }
  const accent2 = { h, s: s * 0.4, l: 27 }
  const heat1 = untilContrast({ h, s: s * 0.75, l: 62 }, HEAT_EMPTY, 3, 'darker')

  // dark: near-black text on it, and itself as text on the dark surface
  const darkAccent = untilContrast({ h, s: Math.min(s, 85), l: Math.max(base.l, 68) }, DARK_SURFACE, 6, 'lighter')
  const darkHeat1 = untilContrast({ h, s: s * 0.5, l: 45 }, DARK_HEAT_EMPTY, 3, 'lighter')

  const out: Record<PaletteVar, Hsl> = {
    '--pal-accent': accent,
    '--pal-accent-hover': accentHover,
    '--pal-accent2': accent2,
    '--pal-accent2-hover': { ...accent2, l: 23 },
    '--pal-accent-soft': { h, s: Math.min(s, 60) * 0.6, l: 95.5 },
    '--pal-heat-1': heat1,
    '--pal-heat-2': { h, s: s * 0.8, l: Math.min(heat1.l - 8, 50) },
    '--pal-heat-3': { h, s: s * 0.85, l: Math.min(heat1.l - 17, 40) },
    '--pal-heat-4': { h, s: s * 0.9, l: Math.min(heat1.l - 26, 30) },
    '--pal-dark-accent': darkAccent,
    '--pal-dark-accent-hover': { ...darkAccent, l: Math.min(96, darkAccent.l + 7) },
    '--pal-dark-accent2': { h, s: s * 0.4, l: 70 },
    '--pal-dark-accent2-hover': { h, s: s * 0.4, l: 77 },
    '--pal-dark-accent-soft': { h, s: Math.min(s, 60) * 0.5, l: 13 },
    '--pal-dark-heat-1': darkHeat1,
    '--pal-dark-heat-2': { h, s: s * 0.6, l: Math.max(darkHeat1.l + 10, 56) },
    '--pal-dark-heat-3': { h, s: s * 0.75, l: Math.max(darkHeat1.l + 22, 70) },
    '--pal-dark-heat-4': { h, s: s * 0.8, l: Math.max(darkHeat1.l + 34, 86) },
  }
  return Object.fromEntries(PALETTE_VARS.map((k) => [k, hslToHex(out[k])])) as Record<PaletteVar, string>
}

export { DARK_ON_ACCENT }
