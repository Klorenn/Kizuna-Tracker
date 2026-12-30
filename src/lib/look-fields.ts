/** The stored look preferences and how they are read back. Shared with the native app (no window, no cookies). */
import { BACKGROUND_LEVELS, SURFACE_LEVELS, parseBackground, type Background, type BackgroundLevel, type SurfaceLevel } from '@/lib/background'
import { parseHexColor, parseSavedColors } from '@/lib/custom-color'
import { COLORS, THEMES, type Color, type Theme } from '@/lib/theme'

export type LookPrefsFields = {
  theme?: Theme
  color?: Color
  /** Active custom accent (`#rrggbb`), or null while a named colour is in use. */
  customHex?: string | null
  background?: Background
  strength?: BackgroundLevel
  surface?: SurfaceLevel
  savedColors?: string[]
}

export type StoredLook = LookPrefsFields & { dirty: boolean }

/** Reads and sanitises a stored JSON blob; null when nothing usable is there. */
export function parseLookPrefs(raw: string | null | undefined): StoredLook | null {
  if (raw == null || raw === '') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const o = parsed as Record<string, unknown>
  const out: StoredLook = { dirty: o.dirty === true }

  if (typeof o.theme === 'string' && (THEMES as readonly string[]).includes(o.theme)) {
    out.theme = o.theme as Theme
  }
  if (typeof o.color === 'string' && (COLORS as readonly string[]).includes(o.color)) {
    out.color = o.color as Color
  }
  if (o.customHex === null) out.customHex = null
  else if (typeof o.customHex === 'string') {
    const hex = parseHexColor(o.customHex)
    if (hex) out.customHex = hex
  }
  if (typeof o.background === 'string') {
    const bg = parseBackground(o.background)
    // parseBackground falls back to liso for junk; only keep if it was a real value
    if ((o.background as string) === bg) out.background = bg
  }
  if (typeof o.strength === 'number' && (BACKGROUND_LEVELS as readonly number[]).includes(o.strength)) {
    out.strength = o.strength as BackgroundLevel
  }
  if (typeof o.surface === 'number' && (SURFACE_LEVELS as readonly number[]).includes(o.surface)) {
    out.surface = o.surface as SurfaceLevel
  }
  if (typeof o.savedColors === 'string') out.savedColors = parseSavedColors(o.savedColors)
  else if (Array.isArray(o.savedColors)) out.savedColors = parseSavedColors(o.savedColors.join(','))

  const hasField =
    out.theme != null ||
    out.color != null ||
    out.customHex !== undefined ||
    out.background != null ||
    out.strength != null ||
    out.surface != null ||
    (out.savedColors != null && out.savedColors.length > 0) ||
    out.dirty
  return hasField ? out : null
}
