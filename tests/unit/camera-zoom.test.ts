import { describe, expect, it } from 'vitest'
import {
  DIGITAL_ZOOM,
  clampZoom,
  hardwareZoomRange,
  nextZoomStep,
  pinchZoom,
  tapToFramePoint,
  zoomCrop,
  zoomLabel,
} from '@/lib/camera-zoom'
import { drawSnapshot } from '@/lib/camera-snapshot'

describe('zoom de la cámara', () => {
  it('usa el zoom del teléfono solo si la cámara lo ofrece', () => {
    expect(hardwareZoomRange(undefined)).toBeNull()
    expect(hardwareZoomRange({ min: 1, max: 1 })).toBeNull()
    expect(hardwareZoomRange({ min: 1, max: 5, step: 0.1 })).toEqual({ min: 1, max: 5 })
  })

  it('limita rangos enormes para que el pellizco sea manejable', () => {
    expect(hardwareZoomRange({ min: 1, max: 30 })).toEqual({ min: 1, max: 8 })
    expect(hardwareZoomRange({ min: 100, max: 400 })).toEqual({ min: 100, max: 400 })
  })

  it('el pellizco escala desde el zoom inicial y respeta los límites', () => {
    expect(pinchZoom(1, 100, 200, DIGITAL_ZOOM)).toBe(2)
    expect(pinchZoom(2, 100, 50, DIGITAL_ZOOM)).toBe(1)
    expect(pinchZoom(2, 100, 1000, DIGITAL_ZOOM)).toBe(4)
    expect(pinchZoom(2, 100, 10, DIGITAL_ZOOM)).toBe(1)
    expect(pinchZoom(2, 0, 10, DIGITAL_ZOOM)).toBe(2)
    expect(clampZoom(Number.NaN, DIGITAL_ZOOM)).toBe(1)
  })

  it('el botón avanza 1x, 2x, 4x y vuelve a 1x', () => {
    expect(nextZoomStep(1, DIGITAL_ZOOM)).toBe(2)
    expect(nextZoomStep(1.4, DIGITAL_ZOOM)).toBe(2)
    expect(nextZoomStep(2, DIGITAL_ZOOM)).toBe(4)
    expect(nextZoomStep(4, DIGITAL_ZOOM)).toBe(1)
    expect(nextZoomStep(2, { min: 1, max: 3 })).toBe(1)
    expect(nextZoomStep(100, { min: 100, max: 400 })).toBe(200)
  })

  it('la etiqueta es el factor sobre la vista más amplia', () => {
    expect(zoomLabel(1, DIGITAL_ZOOM)).toBe('1x')
    expect(zoomLabel(1.52, DIGITAL_ZOOM)).toBe('1,5x')
    expect(zoomLabel(200, { min: 100, max: 400 })).toBe('2x')
  })

  it('el zoom digital recorta el centro del cuadro', () => {
    expect(zoomCrop(1920, 1080, 1)).toEqual({ sx: 0, sy: 0, sw: 1920, sh: 1080 })
    expect(zoomCrop(1920, 1080, 2)).toEqual({ sx: 480, sy: 270, sw: 960, sh: 540 })
  })

  it('la foto con zoom digital dibuja solo el recorte', () => {
    const calls: unknown[][] = []
    const ctx = {
      translate: (...a: unknown[]) => calls.push(['translate', ...a]),
      scale: (...a: unknown[]) => calls.push(['scale', ...a]),
      drawImage: (...a: unknown[]) => calls.push(['drawImage', ...a]),
    }
    const video = {}
    drawSnapshot(ctx, video as CanvasImageSource, 960, 540, 'user', zoomCrop(1920, 1080, 2))
    expect(calls).toEqual([
      ['translate', 960, 0],
      ['scale', -1, 1],
      ['drawImage', video, 480, 270, 960, 540, 0, 0, 960, 540],
    ])
  })
})

describe('tocar para enfocar', () => {
  const box = { width: 400, height: 800 }
  // 1920x1080 cubriendo 400x800: escala 800/1080, sobra ancho a los lados.
  const frame = { width: 1920, height: 1080 }

  it('el centro de la vista es el centro del cuadro', () => {
    expect(tapToFramePoint({ x: 200, y: 400 }, box, frame, { mirrored: false, digitalZoom: 1 })).toEqual({ x: 0.5, y: 0.5 })
  })

  it('tiene en cuenta lo que queda fuera de la vista', () => {
    const p = tapToFramePoint({ x: 0, y: 0 }, box, frame, { mirrored: false, digitalZoom: 1 })
    expect(p.y).toBe(0)
    expect(p.x).toBeCloseTo(0.5 - 200 / (1920 * (800 / 1080)), 5)
  })

  it('la cámara frontal va espejada', () => {
    const plain = tapToFramePoint({ x: 100, y: 400 }, box, frame, { mirrored: false, digitalZoom: 1 })
    const mirrored = tapToFramePoint({ x: 100, y: 400 }, box, frame, { mirrored: true, digitalZoom: 1 })
    expect(mirrored.x).toBeCloseTo(1 - plain.x, 5)
  })

  it('con zoom digital el mismo toque queda más cerca del centro', () => {
    const p = tapToFramePoint({ x: 200, y: 0 }, box, frame, { mirrored: false, digitalZoom: 2 })
    expect(p).toEqual({ x: 0.5, y: 0.25 })
  })
})
