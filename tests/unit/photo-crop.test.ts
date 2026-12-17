import { describe, expect, it } from 'vitest'
import {
  MAX_CROP_ZOOM,
  PHOTO_CROP_JPEG_QUALITY,
  clampCrop,
  coverScale,
  cropRect,
  frameFor,
  imageBox,
  initialCrop,
  panCrop,
  zoomCropTo,
} from '@/lib/photo-crop'

const image = { w: 4000, h: 3000 }
const frame = { w: 300, h: 300 }

describe('encuadre de fotos con los dedos', () => {
  it('la foto siempre cubre el marco', () => {
    expect(coverScale(image, frame)).toBeCloseTo(0.1)
    expect(coverScale({ w: 1000, h: 4000 }, frame)).toBeCloseTo(0.3)
  })

  it('empieza centrada y mostrando el máximo posible', () => {
    expect(cropRect(initialCrop(image), image, frame)).toEqual({ x: 500, y: 0, w: 3000, h: 3000 })
  })

  it('arrastrar mueve la foto con el dedo y no deja bordes vacíos', () => {
    const moved = panCrop(initialCrop(image), 50, 0, image, frame)
    expect(moved.cx).toBeCloseTo(1500)
    expect(panCrop(initialCrop(image), 9999, 9999, image, frame)).toMatchObject({ cx: 1500, cy: 1500 })
    expect(panCrop(initialCrop(image), -9999, 0, image, frame).cx).toBeCloseTo(2500)
  })

  it('el zoom se queda entre 1 y el máximo, y acercar recorta', () => {
    expect(zoomCropTo(initialCrop(image), 0.2, image, frame).zoom).toBe(1)
    expect(zoomCropTo(initialCrop(image), 99, image, frame).zoom).toBe(MAX_CROP_ZOOM)
    const r = cropRect(zoomCropTo(initialCrop(image), 2, image, frame), image, frame)
    expect(r).toEqual({ x: 1250, y: 750, w: 1500, h: 1500 })
  })

  it('alejar desde una esquina vuelve a meter el marco dentro de la foto', () => {
    const corner = clampCrop({ cx: 0, cy: 0, zoom: 4 }, image, frame)
    expect(corner).toEqual({ cx: 375, cy: 375, zoom: 4 })
    expect(clampCrop({ ...corner, zoom: 1 }, image, frame)).toEqual({ cx: 1500, cy: 1500, zoom: 1 })
    expect(clampCrop({ cx: NaN as number, cy: 10, zoom: NaN as number }, image, frame).zoom).toBe(1)
  })

  it('la imagen en pantalla coincide con el recorte', () => {
    const box = imageBox(initialCrop(image), image, frame)
    expect(box.width).toBeCloseTo(400)
    expect(box.height).toBeCloseTo(300)
    expect(box.left).toBeCloseTo(-50)
    expect(box.top).toBeCloseTo(0)
  })

  it('el marco cabe en el espacio libre con su proporción', () => {
    expect(frameFor(1, { w: 360, h: 500 })).toEqual({ w: 360, h: 360 })
    const tall = frameFor(0.5, { w: 360, h: 500 })
    expect(tall.w).toBeCloseTo(250)
    expect(tall.h).toBeCloseTo(500)
  })

  it('el JPEG del encuadre no se sobrecomprime', () => {
    expect(PHOTO_CROP_JPEG_QUALITY).toBeGreaterThanOrEqual(0.9)
  })
})
