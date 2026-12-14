/**
 * Zoom and tap-to-focus maths for the live camera. Where the device exposes an optical/sensor zoom
 * (`MediaStreamTrack.getCapabilities().zoom`) the camera does the zooming; everywhere else the preview is
 * scaled and the photo is cropped to match ("digital" zoom).
 */

export type ZoomRange = { min: number; max: number };

/** Digital zoom is a crop, so past this the photo gets too soft to be worth it. */
export const DIGITAL_ZOOM: ZoomRange = { min: 1, max: 4 };

/** Camera zoom ranges can reach 10x or more; past this the pinch gets too twitchy to aim. */
const MAX_HARDWARE_FACTOR = 8;

/** The usable range from a track's `zoom` capability, or null when the camera cannot zoom. */
export function hardwareZoomRange(cap: unknown): ZoomRange | null {
  if (!cap || typeof cap !== "object") return null;
  const { min, max } = cap as { min?: unknown; max?: unknown };
  if (typeof min !== "number" || typeof max !== "number") return null;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max <= min) return null;
  return { min, max: Math.min(max, min * MAX_HARDWARE_FACTOR) };
}

export function clampZoom(zoom: number, range: ZoomRange): number {
  if (!Number.isFinite(zoom)) return range.min;
  return Math.min(range.max, Math.max(range.min, zoom));
}

/** Zoom while pinching: the zoom the gesture started at, scaled by how far the fingers moved apart. */
export function pinchZoom(startZoom: number, startDistance: number, distance: number, range: ZoomRange): number {
  if (startDistance <= 0) return clampZoom(startZoom, range);
  return clampZoom(startZoom * (distance / startDistance), range);
}

/** The zoom button steps 1x -> 2x -> 4x ... (as far as the range allows) and then back to 1x. */
export function nextZoomStep(zoom: number, range: ZoomRange): number {
  const factor = zoom / range.min;
  for (const step of [2, 4, 8]) {
    if (factor < step - 0.05 && range.min * step <= range.max + 1e-6) return range.min * step;
  }
  return range.min;
}

/** "1x", "1,5x", "2x": the factor relative to the widest view, one decimal at most. */
export function zoomLabel(zoom: number, range: ZoomRange): string {
  const factor = Math.round((zoom / range.min) * 10) / 10;
  return `${String(factor).replace(".", ",")}x`;
}

export type Crop = { sx: number; sy: number; sw: number; sh: number };

/** The centred part of the frame a digital zoom keeps. */
export function zoomCrop(width: number, height: number, zoom: number): Crop {
  const z = Math.max(1, zoom);
  const sw = Math.round(width / z);
  const sh = Math.round(height / z);
  return { sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw, sh };
}

/**
 * Where a tap on the preview lands in the camera frame, as 0..1 coordinates. The preview is the frame
 * scaled to cover the box (centred, overflow hidden), optionally mirrored and digitally zoomed.
 */
export function tapToFramePoint(
  tap: { x: number; y: number },
  box: { width: number; height: number },
  frame: { width: number; height: number },
  opts: { mirrored: boolean; digitalZoom: number },
): { x: number; y: number } {
  const scale = Math.max(box.width / frame.width, box.height / frame.height) * Math.max(1, opts.digitalZoom);
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  let x = clamp01(0.5 + (tap.x - box.width / 2) / (frame.width * scale));
  const y = clamp01(0.5 + (tap.y - box.height / 2) / (frame.height * scale));
  if (opts.mirrored) x = 1 - x;
  return { x, y };
}
