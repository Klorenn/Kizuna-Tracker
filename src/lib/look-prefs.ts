/**
 * Device mirror of look preferences (theme, colour, background, strength, surface, custom hex).
 * Survives native cookie wipes and works offline: the UI always writes here; cookies sync when online.
 * Cleared never on logout — same idea as the background photo (`kizuna:bg-photo`).
 */
import {
  BACKGROUND_LEVELS,
  SURFACE_LEVELS,
  backgroundVars,
  parseBackground,
  parseBackgroundLevel,
  parseSurfaceLevel,
  rememberBackground,
  surfaceAttr,
  surfaceVars,
  type Background,
  type BackgroundLevel,
  type SurfaceLevel,
} from '@/lib/background'
import { CUSTOM_COLOR, PALETTE_VARS, paletteFrom, parseHexColor, parseSavedColors } from '@/lib/custom-color'
import { isOffline } from '@/lib/offline-queue'
import { COLORS, THEMES, parseColor, parseTheme, type Color, type Theme } from '@/lib/theme'

export const LOOK_PREF_KEY = 'kizuna:look'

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

export type SaveResult = { ok: true } | { ok: false; error: string }

export type CommitLookResult =
  | { ok: true; pending?: boolean }
  | { ok: false; error: string; reverted: boolean }

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage
  } catch {
    return null
  }
}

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

export function readLookPrefs(): StoredLook | null {
  const s = storage()
  if (!s) return null
  return parseLookPrefs(s.getItem(LOOK_PREF_KEY))
}

/**
 * Merges fields into the device mirror. Unknown enum values are dropped.
 * When `background` is set, also writes `kizuna:bg` (survives cookie wipe like before).
 */
export function writeLookPrefs(partial: LookPrefsFields, opts?: { dirty?: boolean }): void {
  const s = storage()
  if (!s) return
  const prev = readLookPrefs() ?? { dirty: false }
  const next: StoredLook = { ...prev }

  if (partial.theme !== undefined) {
    if ((THEMES as readonly string[]).includes(partial.theme)) next.theme = partial.theme
    else delete next.theme
  }
  if (partial.color !== undefined) {
    if ((COLORS as readonly string[]).includes(partial.color)) next.color = partial.color
    else delete next.color
  }
  if (partial.customHex !== undefined) {
    if (partial.customHex === null) next.customHex = null
    else {
      const hex = parseHexColor(partial.customHex)
      if (hex) next.customHex = hex
      else delete next.customHex
    }
  }
  if (partial.background !== undefined) {
    const bg = parseBackground(partial.background)
    if (partial.background === bg) {
      next.background = bg
      rememberBackground(bg)
    } else delete next.background
  }
  if (partial.strength !== undefined) {
    if ((BACKGROUND_LEVELS as readonly number[]).includes(partial.strength)) next.strength = partial.strength
    else delete next.strength
  }
  if (partial.surface !== undefined) {
    if ((SURFACE_LEVELS as readonly number[]).includes(partial.surface)) next.surface = partial.surface
    else delete next.surface
  }
  if (partial.savedColors !== undefined) {
    next.savedColors = parseSavedColors(partial.savedColors.join(','))
  }
  if (opts?.dirty === true) next.dirty = true
  else if (opts?.dirty === false) next.dirty = false

  try {
    s.setItem(LOOK_PREF_KEY, JSON.stringify(next))
  } catch {
    // storage full or blocked
  }
}

export function isLookDirty(): boolean {
  return readLookPrefs()?.dirty === true
}

export function markLookDirty(): void {
  writeLookPrefs({}, { dirty: true })
}

export function clearLookDirty(): void {
  writeLookPrefs({}, { dirty: false })
}

/** Paints look fields on `<html>` (dataset + CSS variables). Safe to call from the client only. */
export function applyLookToDocument(prefs: LookPrefsFields): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  if (prefs.theme != null) root.dataset.theme = prefs.theme

  if (prefs.customHex) {
    const hex = parseHexColor(prefs.customHex)
    if (hex) {
      for (const [name, value] of Object.entries(paletteFrom(hex))) root.style.setProperty(name, value)
      root.dataset.color = CUSTOM_COLOR
    }
  } else if (prefs.customHex === null && prefs.color != null) {
    for (const name of PALETTE_VARS) root.style.removeProperty(name)
    root.dataset.color = prefs.color
  } else if (prefs.color != null) {
    for (const name of PALETTE_VARS) root.style.removeProperty(name)
    root.dataset.color = prefs.color
  }

  if (prefs.background != null) {
    root.dataset.bg = prefs.background
    rememberBackground(prefs.background)
  }

  if (prefs.strength != null) {
    const level = parseBackgroundLevel(String(prefs.strength))
    for (const [name, value] of Object.entries(backgroundVars(level))) root.style.setProperty(name, value)
  }

  if (prefs.surface != null) {
    const level = parseSurfaceLevel(String(prefs.surface))
    root.dataset.surface = surfaceAttr(level)
    for (const [name, value] of Object.entries(surfaceVars(level))) root.style.setProperty(name, value)
  }
}

/**
 * Apply + local persist always. Online: also save to cookies.
 * Network failure / offline → keep the choice, leave dirty (caller marked via persistLocal).
 * Server refusal → revert UI + persist previous (unless a later choice already replaced it).
 */
export async function commitLookChange<T>(args: {
  next: T
  previous: T
  apply: (v: T) => void
  /** Writes localStorage for `next` (and typically marks dirty). */
  persistLocal: (v: T) => void
  saveRemote: (v: T) => Promise<SaveResult>
  stillCurrent: () => boolean
  /** Cleared after a successful cookie write. */
  markSynced?: () => void
}): Promise<CommitLookResult> {
  const { next, previous, apply, persistLocal, saveRemote, stillCurrent, markSynced } = args
  apply(next)
  persistLocal(next)

  if (isOffline()) {
    markLookDirty()
    return { ok: true, pending: true }
  }

  let result: SaveResult
  try {
    result = await saveRemote(next)
  } catch {
    markLookDirty()
    return { ok: true, pending: true }
  }

  if (result.ok) {
    markSynced?.()
    return { ok: true }
  }

  if (stillCurrent()) {
    apply(previous)
    persistLocal(previous)
    return { ok: false, error: result.error, reverted: true }
  }
  return { ok: false, error: result.error, reverted: false }
}

/** Seed missing look fields from what the server painted on `<html>`. */
export function seedLookFromDocument(): LookPrefsFields {
  if (typeof document === 'undefined') return {}
  const root = document.documentElement
  const colorAttr = root.dataset.color
  const custom = colorAttr === CUSTOM_COLOR
  const bgK = root.style.getPropertyValue('--bg-k').trim()
  const strength =
    bgK !== '' && Number.isFinite(Number(bgK))
      ? parseBackgroundLevel(String(Math.round(Number(bgK) * 100)))
      : undefined
  const surfaceRaw = root.dataset.surface
  const surface =
    surfaceRaw === 'cristal' ? parseSurfaceLevel('40') : surfaceRaw === 'solida' ? (0 as SurfaceLevel) : undefined

  return {
    theme: parseTheme(root.dataset.theme),
    color: custom ? undefined : parseColor(colorAttr),
    background: parseBackground(root.dataset.bg),
    strength,
    surface,
  }
}

/**
 * Remote writers used by RestoreLook / online flush. Kept as a type so the client component
 * can pass the real server actions without this module importing `"use server"`.
 */
export type LookSyncActions = {
  setTheme: (theme: string) => Promise<SaveResult>
  setColor: (color: string) => Promise<SaveResult>
  setCustomColor: (hex: string) => Promise<SaveResult>
  setBackground: (bg: string) => Promise<SaveResult>
  setBackgroundStrength: (level: number) => Promise<SaveResult>
  setSurface: (level: number) => Promise<SaveResult>
}

/** Pushes dirty (or forced) device prefs to cookies. Returns whether every call succeeded. */
export async function flushLookToServer(actions: LookSyncActions, prefs?: StoredLook | null): Promise<boolean> {
  if (isOffline()) return false
  const stored = prefs ?? readLookPrefs()
  if (!stored) return false

  const jobs: Array<() => Promise<SaveResult>> = []
  if (stored.theme) jobs.push(() => actions.setTheme(stored.theme!))
  if (stored.customHex) jobs.push(() => actions.setCustomColor(stored.customHex!))
  else if (stored.color) jobs.push(() => actions.setColor(stored.color!))
  if (stored.background) jobs.push(() => actions.setBackground(stored.background!))
  if (stored.strength != null) jobs.push(() => actions.setBackgroundStrength(stored.strength!))
  if (stored.surface != null) jobs.push(() => actions.setSurface(stored.surface!))

  if (jobs.length === 0) {
    clearLookDirty()
    return true
  }

  let allOk = true
  for (const job of jobs) {
    try {
      const r = await job()
      if (!r.ok) allOk = false
    } catch {
      markLookDirty()
      return false
    }
  }
  if (allOk) clearLookDirty()
  else markLookDirty()
  return allOk
}
