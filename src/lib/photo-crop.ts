/**
 * Framing a photo with the fingers (PhotoCropper): the picture always covers the frame; the person
 * drags it and pinches to zoom. `cx, cy` is the point of the picture (in its own pixels) shown at the
 * centre of the frame; `zoom` is 1 when the picture just covers the frame.
 */
export type Size = { w: number; h: number }
export type Crop = { cx: number; cy: number; zoom: number }
export const MAX_CROP_ZOOM = 5

/** JPEG quality (0–1) for the framed export — keep high; size is capped by `outWidth`. */
export const PHOTO_CROP_JPEG_QUALITY = 0.92

/** Screen pixels per picture pixel when the picture just covers the frame. */
export function coverScale(image: Size, frame: Size): number {
  return Math.max(frame.w / image.w, frame.h / image.h)
}

export function initialCrop(image: Size): Crop {
  return { cx: image.w / 2, cy: image.h / 2, zoom: 1 }
}

/** Keeps the zoom in range and the frame inside the picture (no empty edges). */
export function clampCrop(crop: Crop, image: Size, frame: Size): Crop {
  const zoom = Math.min(MAX_CROP_ZOOM, Math.max(1, Number.isFinite(crop.zoom) ? crop.zoom : 1))
  const scale = coverScale(image, frame) * zoom
  const halfW = Math.min(image.w / 2, frame.w / scale / 2)
  const halfH = Math.min(image.h / 2, frame.h / scale / 2)
  return {
    zoom,
    cx: Math.min(image.w - halfW, Math.max(halfW, crop.cx)),
    cy: Math.min(image.h - halfH, Math.max(halfH, crop.cy)),
  }
}

/** A drag of (dx, dy) screen pixels moves the picture with the finger. */
export function panCrop(crop: Crop, dx: number, dy: number, image: Size, frame: Size): Crop {
  const scale = coverScale(image, frame) * crop.zoom
  return clampCrop({ ...crop, cx: crop.cx - dx / scale, cy: crop.cy - dy / scale }, image, frame)
}

/** A pinch: the zoom it started at times how far the fingers spread. */
export function zoomCropTo(crop: Crop, zoom: number, image: Size, frame: Size): Crop {
  return clampCrop({ ...crop, zoom }, image, frame)
}

/** The part of the picture inside the frame, in picture pixels (for drawImage). */
export function cropRect(crop: Crop, image: Size, frame: Size): { x: number; y: number; w: number; h: number } {
  const c = clampCrop(crop, image, frame)
  const scale = coverScale(image, frame) * c.zoom
  const w = frame.w / scale
  const h = frame.h / scale
  return { x: c.cx - w / 2, y: c.cy - h / 2, w, h }
}

/** Where the <img> sits inside the frame, in screen pixels. */
export function imageBox(crop: Crop, image: Size, frame: Size): { left: number; top: number; width: number; height: number } {
  const scale = coverScale(image, frame) * crop.zoom
  return { left: frame.w / 2 - crop.cx * scale, top: frame.h / 2 - crop.cy * scale, width: image.w * scale, height: image.h * scale }
}

/** The largest frame of `aspect` (width / height) that fits the space left on screen. */
export function frameFor(aspect: number, space: Size): Size {
  const w = Math.max(1, Math.min(space.w, space.h * aspect))
  return { w, h: w / aspect }
}
