"use client";

import { ArrowsClockwise, Lightning, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CAMERA_SNAPSHOT_QUALITY,
  cameraVideoConstraints,
  cameraVideoConstraintsRelaxed,
  captureSizeUpgrade,
  preferredStartupFocusMode,
  preferredTapFocusMode,
  trackSupportsTorch,
} from "@/lib/camera-constraints";
import { drawSnapshot, isMirrored, takeStillPhoto, type CameraFacing } from "@/lib/camera-snapshot";
import {
  DIGITAL_ZOOM,
  hardwareZoomRange,
  nextZoomStep,
  pinchZoom,
  tapToFramePoint,
  zoomCrop,
  zoomLabel,
  type ZoomRange,
} from "@/lib/camera-zoom";

/** Camera controls that lib.dom does not type yet (Image Capture spec). */
type CameraCapabilities = {
  zoom?: unknown;
  focusMode?: string[];
  torch?: boolean;
  width?: { max?: number };
  height?: { max?: number };
};
type CameraConstraints = {
  zoom?: number;
  focusMode?: string;
  pointsOfInterest?: { x: number; y: number }[];
  torch?: boolean;
};

/** `hardware`: the camera itself zooms. Otherwise the preview is scaled and the photo cropped. */
type ZoomMode = { range: ZoomRange; hardware: boolean };
const DIGITAL_MODE: ZoomMode = { range: DIGITAL_ZOOM, hardware: false };

/** A touch that moves less than this (px) and lifts quickly is a tap to focus. */
const TAP_SLOP = 12;
const TAP_MS = 350;

function applyCamera(track: MediaStreamTrack | undefined, set: CameraConstraints): Promise<void> {
  if (!track) return Promise.resolve();
  return track.applyConstraints({ advanced: [set as MediaTrackConstraintSet] }).catch(() => {});
}

/**
 * Live camera (Figma 06). Custom `getUserMedia` → `<video>` → canvas snapshot (not expo-image-picker).
 * Asks for a high ideal resolution; tap-to-focus / continuous AF only when the track reports
 * `focusMode` (often missing on iOS Safari — the OS autofocus still runs). Torch/flash only when
 * the track reports `torch`. Fallback uses the system camera via `<input capture>`, which keeps
 * native focus and full sensor resolution.
 */
export function CameraCapture({
  title,
  onCapture,
  onClose,
}: {
  title: string;
  onCapture: (blob: Blob) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<CameraFacing>("environment");
  const [mode, setMode] = useState<"starting" | "live" | "fallback">("starting");
  const [zoomMode, setZoomMode] = useState<ZoomMode>(DIGITAL_MODE);
  const [zoom, setZoom] = useState(DIGITAL_MODE.range.min);
  /** Focus mode to request on tap, or null when this camera cannot be told where to focus. */
  const [focusMode, setFocusMode] = useState<string | null>(null);
  const [focusRing, setFocusRing] = useState<{ x: number; y: number; key: number } | null>(null);
  /** Torch only when this track exposes it (often rear camera on Android Chrome). */
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const zoomRef = useRef(zoom);
  const zoomJob = useRef<{ busy: boolean; wanted: number | null }>({ busy: false, wanted: null });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const tap = useRef<{ x: number; y: number; at: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMode("fallback");
        return;
      }
      try {
        // Prefer high ideal size; if the device rejects the min width/height, retry without the floor.
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: cameraVideoConstraints(facing),
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: cameraVideoConstraintsRelaxed(facing),
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const opened = (track?.getCapabilities?.() ?? {}) as CameraCapabilities;
        const upgrade = captureSizeUpgrade(opened);
        if (track && upgrade) {
          await track
            .applyConstraints({ width: { ideal: upgrade.width }, height: { ideal: upgrade.height } })
            .catch(() => {});
        }
        const caps = (track?.getCapabilities?.() ?? opened) as CameraCapabilities;
        const range = hardwareZoomRange(caps.zoom);
        const next = range ? { range, hardware: true } : DIGITAL_MODE;
        setZoomMode(next);
        zoomRef.current = next.range.min;
        setZoom(next.range.min);
        if (range) void applyCamera(track, { zoom: range.min });
        const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
        const startupFocus = preferredStartupFocusMode(modes);
        if (startupFocus) void applyCamera(track, { focusMode: startupFocus });
        setFocusMode(preferredTapFocusMode(modes));
        const hasTorch = trackSupportsTorch(caps);
        setTorchAvailable(hasTorch);
        setTorchOn(false);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setMode("live");
      } catch {
        if (!cancelled) setMode("fallback");
      }
    }
    void start();
    return () => {
      cancelled = true;
      // release the camera when leaving or switching
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  const digitalZoom = zoomMode.hardware ? 1 : zoom;

  const snap = useCallback(() => {
    void (async () => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      const crop = digitalZoom > 1 ? zoomCrop(video.videoWidth, video.videoHeight, digitalZoom) : undefined;
      // Back camera, no digital crop: a still from ImageCapture is sharper than a preview frame.
      if (!crop && !isMirrored(facing)) {
        const still = await takeStillPhoto(streamRef.current?.getVideoTracks()[0]);
        if (still) {
          onCapture(still);
          return;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = crop ? crop.sw : video.videoWidth;
      canvas.height = crop ? crop.sh : video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawSnapshot(ctx, video, canvas.width, canvas.height, facing, crop);
      canvas.toBlob((b) => b && onCapture(b), "image/jpeg", CAMERA_SNAPSHOT_QUALITY);
    })();
  }, [onCapture, facing, digitalZoom]);

  /** The camera takes a moment per zoom change: send one at a time, always ending on the latest. */
  const sendHardwareZoom = useCallback((value: number) => {
    const job = zoomJob.current;
    job.wanted = value;
    if (job.busy) return;
    job.busy = true;
    void (async () => {
      while (job.wanted !== null) {
        const z = job.wanted;
        job.wanted = null;
        await applyCamera(streamRef.current?.getVideoTracks()[0], { zoom: z });
      }
      job.busy = false;
    })();
  }, []);

  const changeZoom = useCallback(
    (value: number) => {
      zoomRef.current = value;
      setZoom(value);
      if (zoomMode.hardware) sendHardwareZoom(value);
    },
    [zoomMode.hardware, sendHardwareZoom],
  );

  const focusAt = useCallback(
    (x: number, y: number, box: DOMRect) => {
      const video = videoRef.current;
      if (!focusMode || !video?.videoWidth) return;
      const point = tapToFramePoint(
        { x, y },
        { width: box.width, height: box.height },
        { width: video.videoWidth, height: video.videoHeight },
        { mirrored: isMirrored(facing), digitalZoom },
      );
      void applyCamera(streamRef.current?.getVideoTracks()[0], { focusMode, pointsOfInterest: [point] });
      setFocusRing({ x, y, key: Date.now() });
    },
    [focusMode, facing, digitalZoom],
  );

  const toggleTorch = useCallback(() => {
    if (!torchAvailable) return;
    const next = !torchOn;
    setTorchOn(next);
    void applyCamera(streamRef.current?.getVideoTracks()[0], { torch: next });
  }, [torchAvailable, torchOn]);

  useEffect(() => {
    if (!focusRing) return;
    const t = setTimeout(() => setFocusRing(null), 900);
    return () => clearTimeout(t);
  }, [focusRing]);

  function pinchDistance(): number {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      tap.current = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    } else {
      tap.current = null;
      pinch.current = pointers.current.size === 2 ? { distance: pinchDistance(), zoom: zoomRef.current } : null;
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      changeZoom(pinchZoom(pinch.current.zoom, pinch.current.distance, pinchDistance(), zoomMode.range));
    } else if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > TAP_SLOP) {
      tap.current = null;
    }
  }

  function onPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
    const t = tap.current;
    tap.current = null;
    if (e.type !== "pointerup" || !t || e.timeStamp - t.at > TAP_MS) return;
    const box = e.currentTarget.getBoundingClientRect();
    focusAt(e.clientX - box.left, e.clientY - box.top, box);
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-media text-on-media">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          style={digitalZoom > 1 ? { transform: `scale(${digitalZoom})` } : undefined}
          className={`absolute inset-0 size-full object-cover ${isMirrored(facing) ? "-scale-x-100" : ""} ${mode === "live" ? "" : "invisible"}`}
        />
        {mode === "live" ? (
          // Pinch to zoom, tap to focus. touch-none keeps the browser from zooming the page instead.
          <div
            className="absolute inset-0 touch-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerLeave={onPointerEnd}
          >
            {focusRing ? (
              <span
                key={focusRing.key}
                aria-hidden
                style={{ left: focusRing.x, top: focusRing.y }}
                className="pointer-events-none absolute size-16 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-on-media"
              />
            ) : null}
          </div>
        ) : null}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="flex w-full items-center">
            <button
              type="button"
              aria-label="Cerrar"
              onClick={onClose}
              className="inline-flex size-11 items-center justify-center rounded-full bg-media/60"
            >
              <X size={20} weight="light" aria-hidden />
            </button>
            <h1 className="flex-1 text-center text-body font-medium">{title} · foto en vivo</h1>
            {mode === "live" && torchAvailable ? (
              <button
                type="button"
                aria-label={torchOn ? "Apagar flash" : "Encender flash"}
                aria-pressed={torchOn}
                onClick={toggleTorch}
                className={`inline-flex size-11 items-center justify-center rounded-full ${
                  torchOn ? "bg-accent text-on-accent" : "bg-media/60"
                }`}
              >
                <Lightning size={20} weight={torchOn ? "fill" : "light"} aria-hidden />
              </button>
            ) : (
              <span className="size-11 shrink-0" aria-hidden />
            )}
          </div>
        </div>
        {mode === "fallback" ? (
          <p className="absolute inset-x-0 top-1/2 px-8 text-center text-body">
            No pudimos abrir la cámara. Usa la cámara de tu teléfono.
          </p>
        ) : null}
      </div>
      <div className="flex flex-col items-center gap-4 bg-media px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5">
        <p className="text-small">
          {mode === "live"
            ? focusMode
              ? "Pellizca para acercar. Toca para enfocar."
              : "Pellizca para acercar."
            : "Toma la foto ahora."}
        </p>
        <div className="relative flex w-full items-center justify-center">
          {mode === "fallback" ? (
            <label className="inline-flex h-12 cursor-pointer items-center justify-center rounded-md bg-accent px-5 text-body font-medium text-on-accent">
              Abrir la cámara
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onCapture(f);
                }}
              />
            </label>
          ) : (
            <button
              type="button"
              aria-label="Tomar foto"
              disabled={mode !== "live"}
              onClick={snap}
              className="flex size-[76px] items-center justify-center rounded-full border-[3px] border-on-media disabled:opacity-50"
            >
              <span className="size-[62px] rounded-full bg-on-media" />
            </button>
          )}
          {mode === "live" ? (
            <button
              type="button"
              aria-label={`Zoom ${zoomLabel(zoom, zoomMode.range)}. Cambiar zoom`}
              onClick={() => changeZoom(nextZoomStep(zoom, zoomMode.range))}
              className="absolute left-0 inline-flex size-11 items-center justify-center rounded-full bg-on-media/15 text-small font-medium tabular-nums"
            >
              {zoomLabel(zoom, zoomMode.range)}
            </button>
          ) : null}
          {mode === "live" ? (
            <button
              type="button"
              aria-label="Cambiar de cámara"
              onClick={() => {
                setMode("starting");
                setFacing((f) => (f === "environment" ? "user" : "environment"));
              }}
              className="absolute right-0 inline-flex size-11 items-center justify-center rounded-full bg-on-media/15"
            >
              <ArrowsClockwise size={20} weight="light" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
