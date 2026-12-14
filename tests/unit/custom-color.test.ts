import { describe, expect, it } from 'vitest'
import {
  DARK_ON_ACCENT,
  MAX_SAVED_COLORS,
  PALETTE_VARS,
  contrast,
  hexToHsl,
  hslToHex,
  paletteFrom,
  parseHexColor,
  parseSavedColors,
  withSavedColor,
} from '@/lib/custom-color'

// the extremes a person can pick: pure hues, near white, near black, greys, pastels, neons
const PICKS = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#ffffff', '#000000', '#808080', '#f8e8ef', '#101820', '#39ff14', '#3a7a4b', '#e91e63']

describe('color personalizado', () => {
  it('solo acepta #rrggbb', () => {
    expect(parseHexColor('#3A7A4B')).toBe('#3a7a4b')
    expect(parseHexColor(' #3a7a4b ')).toBe('#3a7a4b')
    for (const bad of ['3a7a4b', '#3a7', '#3a7a4b;', 'red', 'url(x)', '', null, 42]) expect(parseHexColor(bad)).toBeNull()
  })

  it('ida y vuelta entre hex y HSL', () => {
    for (const hex of ['#3a7a4b', '#ff0000', '#808080', '#000000', '#ffffff', '#e91e63']) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex)
    }
  })

  it.each(PICKS)('%s da una paleta completa y legible', (hex) => {
    const p = paletteFrom(hex)
    expect(Object.keys(p)).toEqual([...PALETTE_VARS])
    for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9a-f]{6}$/)
    // light: white text on the accent, the accent as text on paper and surface
    expect(contrast(p['--pal-accent'], '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p['--pal-accent'], '#fafafa')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p['--pal-accent-hover'], '#ffffff')).toBeGreaterThanOrEqual(4.5)
    // dark: near-black text on the accent, the accent as text on paper and surface
    expect(contrast(p['--pal-dark-accent'], DARK_ON_ACCENT)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p['--pal-dark-accent'], '#161618')).toBeGreaterThanOrEqual(4.5)
    // the heatmap's first step stands out from an empty day in both themes
    expect(contrast(p['--pal-heat-1'], '#f1f1f0')).toBeGreaterThanOrEqual(3)
    expect(contrast(p['--pal-dark-heat-1'], '#232327')).toBeGreaterThanOrEqual(3)
    // ink text on the soft tint
    expect(contrast(p['--pal-accent-soft'], '#111111')).toBeGreaterThanOrEqual(12)
    expect(contrast(p['--pal-dark-accent-soft'], '#ededed')).toBeGreaterThanOrEqual(10)
  })

  it('conserva el tono que eligió la persona', () => {
    const green = hexToHsl(paletteFrom('#22c55e')['--pal-accent'])
    expect(Math.abs(green.h - hexToHsl('#22c55e').h)).toBeLessThan(3)
  })

  it('colores guardados: válidos, sin repetir y con tope', () => {
    expect(parseSavedColors('#111111,#222222,nope,#111111')).toEqual(['#111111', '#222222'])
    expect(parseSavedColors(undefined)).toEqual([])
    const many = Array.from({ length: 12 }, (_, i) => `#0000${(i + 16).toString(16)}`)
    expect(parseSavedColors(many.join(','))).toHaveLength(MAX_SAVED_COLORS)
  })

  it('guardar pone el color primero y no lo duplica', () => {
    expect(withSavedColor(['#111111', '#222222'], '#333333')).toEqual(['#333333', '#111111', '#222222'])
    expect(withSavedColor(['#111111', '#222222'], '#222222')).toEqual(['#222222', '#111111'])
    const full = Array.from({ length: MAX_SAVED_COLORS }, (_, i) => `#0000${(i + 16).toString(16)}`)
    expect(withSavedColor(full, '#abcdef')).toHaveLength(MAX_SAVED_COLORS)
  })
})
