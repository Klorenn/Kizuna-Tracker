export type CameraFacing = "environment" | "user";

type SnapshotContext = Pick<CanvasRenderingContext2D, "translate" | "scale" | "drawImage">;

/** The front camera is shown as a mirror, like every phone camera app; the back camera is shown as is. */
export function isMirrored(facing: CameraFacing): boolean {
  return facing === "user";
}

/** Draws the frame so the saved photo matches the preview: flipped horizontally for the front camera. */
export function drawSnapshot(
  ctx: SnapshotContext,
  source: CanvasImageSource,
  width: number,
  height: number,
  facing: CameraFacing,
): void {
  if (isMirrored(facing)) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, width, height);
}
