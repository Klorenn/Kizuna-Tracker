import { describe, expect, it } from 'vitest'
import {
  CAMERA_IDEAL_HEIGHT,
  CAMERA_IDEAL_WIDTH,
  CAMERA_MIN_HEIGHT,
  CAMERA_MIN_WIDTH,
  CAMERA_SNAPSHOT_QUALITY,
  cameraVideoConstraints,
  cameraVideoConstraintsRelaxed,
  captureSizeUpgrade,
  preferredStartupFocusMode,
  preferredTapFocusMode,
  trackSupportsTorch,
} from '@/lib/camera-constraints'

describe('cameraVideoConstraints', () => {
  it('pide resolución alta para no quedarse en 640×480 del navegador', () => {
    expect(CAMERA_IDEAL_WIDTH).toBeGreaterThanOrEqual(1920)
    expect(CAMERA_IDEAL_HEIGHT).toBeGreaterThanOrEqual(1080)
    expect(CAMERA_SNAPSHOT_QUALITY).toBeGreaterThanOrEqual(0.92)

    const c = cameraVideoConstraints('environment')
    expect(c.facingMode).toEqual({ ideal: 'environment' })
    expect(c.width).toEqual({ min: CAMERA_MIN_WIDTH, ideal: CAMERA_IDEAL_WIDTH })
    expect(c.height).toEqual({ min: CAMERA_MIN_HEIGHT, ideal: CAMERA_IDEAL_HEIGHT })
  })

  it('relajado: sin mínimo, ideal Full HD, para dispositivos que rechazan el floor', () => {
    const c = cameraVideoConstraintsRelaxed('user')
    expect(c.facingMode).toEqual({ ideal: 'user' })
    expect(c.width).toEqual({ ideal: 1920 })
    expect(c.height).toEqual({ ideal: 1080 })
  })

  it('después de abrir, pide el máximo del sensor sin pasar de 4K', () => {
    expect(captureSizeUpgrade({ width: { max: 1920 }, height: { max: 1080 } })).toEqual({ width: 1920, height: 1080 })
    expect(captureSizeUpgrade({ width: { max: 4032 }, height: { max: 3024 } })).toEqual({ width: 3840, height: 2880 })
    expect(captureSizeUpgrade({ width: { max: 640 }, height: { max: 480 } })).toBeNull()
    expect(captureSizeUpgrade({})).toBeNull()
  })
})

describe('focus mode helpers', () => {
  it('al arrancar prefiere continuous para que el preview se mantenga nítido', () => {
    expect(preferredStartupFocusMode(['single-shot', 'continuous'])).toBe('continuous')
    expect(preferredStartupFocusMode(['single-shot'])).toBe('single-shot')
    expect(preferredStartupFocusMode([])).toBeNull()
  })

  it('al tocar prefiere single-shot (o continuous si es lo único)', () => {
    expect(preferredTapFocusMode(['continuous', 'single-shot'])).toBe('single-shot')
    expect(preferredTapFocusMode(['continuous'])).toBe('continuous')
    expect(preferredTapFocusMode(['manual'])).toBeNull()
  })
})

describe('trackSupportsTorch', () => {
  it('solo cuando el track declara torch: true', () => {
    expect(trackSupportsTorch({ torch: true })).toBe(true)
    expect(trackSupportsTorch({ torch: false })).toBe(false)
    expect(trackSupportsTorch({})).toBe(false)
    expect(trackSupportsTorch(null)).toBe(false)
    expect(trackSupportsTorch(undefined)).toBe(false)
  })
})
