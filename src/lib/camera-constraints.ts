import type { CameraFacing } from "@/lib/camera-snapshot";

/**
 * Ideal capture size for habit proof photos. Browsers pick the closest mode the
 * camera supports; without an ideal, many phones stay at 640×480 or 1280×720.
 */
export const CAMERA_IDEAL_WIDTH = 3840;
export const CAMERA_IDEAL_HEIGHT = 2160;
/** Floor so old devices still open a usable stream instead of failing the constraint. */
export const CAMERA_MIN_WIDTH = 1280;
export const CAMERA_MIN_HEIGHT = 720;

/** JPEG quality when drawing the live frame to a blob (0–1). */
export const CAMERA_SNAPSHOT_QUALITY = 0.95;

/**
 * `getUserMedia` video constraints for the in-app camera.
 *
 * Focus / torch / zoom are not set here: those need the track's capabilities after
 * the stream opens (see CameraCapture). Safari often has no `focusMode` / POI API;
 * tap-to-focus is best-effort. Torch is offered in the UI only when the track reports it.
 */

/** True when `MediaStreamTrack.getCapabilities()` includes a usable torch/flash. */
export function trackSupportsTorch(capabilities: { torch?: boolean } | null | undefined): boolean {
  return capabilities?.torch === true;
}
export function cameraVideoConstraints(facing: CameraFacing): MediaTrackConstraints {
  return {
    facingMode: { ideal: facing },
    width: { min: CAMERA_MIN_WIDTH, ideal: CAMERA_IDEAL_WIDTH },
    height: { min: CAMERA_MIN_HEIGHT, ideal: CAMERA_IDEAL_HEIGHT },
  };
}

/** Softer ask when the device rejects the min width/height floor. */
export function cameraVideoConstraintsRelaxed(facing: CameraFacing): MediaTrackConstraints {
  return {
    facingMode: { ideal: facing },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  };
}
/** Prefer continuous AF when the camera reports it, so the preview stays sharp before a tap. */
export function preferredStartupFocusMode(focusModes: readonly string[]): string | null {
  if (focusModes.includes("continuous")) return "continuous";
  if (focusModes.includes("single-shot")) return "single-shot";
  return null;
}

/** Mode used when the person taps to focus (single-shot if available, else continuous). */
export function preferredTapFocusMode(focusModes: readonly string[]): string | null {
  if (focusModes.includes("single-shot")) return "single-shot";
  if (focusModes.includes("continuous")) return "continuous";
  return null;
}
