export type CameraFacing = "environment" | "user";

type SnapshotContext = Pick<CanvasRenderingContext2D, "translate" | "scale" | "drawImage">;

/** The front camera is shown as a mirror, like every phone camera app; the back camera is shown as is. */
export function isMirrored(facing: CameraFacing): boolean {
  return facing === "user";
}

/**
 * Draws the frame so the saved photo matches the preview: flipped horizontally for the front camera and,
 * with a digital zoom, only the `crop` part of the frame (see zoomCrop).
 */
export function drawSnapshot(
  ctx: SnapshotContext,
  source: CanvasImageSource,
  width: number,
  height: number,
  facing: CameraFacing,
  crop?: { sx: number; sy: number; sw: number; sh: number },
): void {
  if (isMirrored(facing)) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  if (crop) ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  else ctx.drawImage(source, 0, 0, width, height);
}

type ImageCaptureLike = { takePhoto: () => Promise<Blob> };
type ImageCaptureCtor = new (track: MediaStreamTrack) => ImageCaptureLike;

/**
 * Full-resolution still from the camera pipeline, when the browser exposes ImageCapture.
 * A video frame is limited by the preview stream (often 640×480 in a WebView); takePhoto uses
 * the sensor. Null when the API is missing or the capture fails, so the caller can fall back.
 */
export async function takeStillPhoto(track: MediaStreamTrack | undefined): Promise<Blob | null> {
  if (!track) return null;
  const Ctor = (globalThis as unknown as { ImageCapture?: ImageCaptureCtor }).ImageCapture;
  if (!Ctor) return null;
  try {
    const blob = await new Ctor(track).takePhoto();
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}
