"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PHOTO_CROP_JPEG_QUALITY,
  cropRect,
  frameFor,
  imageBox,
  initialCrop,
  panCrop,
  zoomCropTo,
  type Crop,
  type Size,
} from "@/lib/photo-crop";

/**
 * Full-screen framing of a photo: drag to move, pinch (or the mouse wheel) to zoom, like a phone's
 * own cropper. `aspect` is the frame's width / height; `round` shows a circle (profile photos) while
 * still saving the square. Hands back a JPEG `outWidth` pixels wide at high quality
 * (crop itself does not downscale past `outWidth`; callers choose the edge length).
 */
export function PhotoCropper({
  photo,
  aspect,
  round = false,
  outWidth,
  title,
  confirmLabel = "Usar foto",
  onDone,
  onCancel,
}: {
  photo: Blob;
  aspect: number;
  round?: boolean;
  outWidth: number;
  title: string;
  confirmLabel?: string;
  onDone: (jpeg: Blob) => void;
  onCancel: () => void;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [image, setImage] = useState<Size | null>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(photo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  // the frame follows the space left between the header and the buttons
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const measure = () => setFrame(frameFor(aspect, { w: area.clientWidth - 32, h: area.clientHeight - 32 }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [aspect]);

  // the page behind must not scroll or bounce while framing
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const ready = image && frame && crop;
  const box = ready ? imageBox(crop, image, frame) : null;

  function distance(): number {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  function onPointerDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = pointers.current.size === 2 && crop ? { distance: distance(), zoom: crop.zoom } : null;
  }
  function onPointerMove(e: React.PointerEvent) {
    const last = pointers.current.get(e.pointerId);
    if (!last || !image || !frame) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2) {
      const start = pinch.current;
      const now = distance();
      if (start && start.distance > 0 && now > 0) setCrop((c) => (c ? zoomCropTo(c, start.zoom * (now / start.distance), image, frame) : c));
      return;
    }
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    setCrop((c) => (c ? panCrop(c, dx, dy, image, frame) : c));
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  }
  function onWheel(e: React.WheelEvent) {
    if (!image || !frame) return;
    setCrop((c) => (c ? zoomCropTo(c, c.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), image, frame) : c));
  }

  function done() {
    const img = imgRef.current;
    if (!img || !image || !frame || !crop) return;
    setSaving(true);
    const r = cropRect(crop, image, frame);
    const canvas = document.createElement("canvas");
    // never upscale: a small picture is saved at its own size
    canvas.width = Math.round(Math.min(outWidth, r.w));
    canvas.height = Math.round(canvas.width / aspect);
    const ctx = canvas.getContext("2d");
    if (!ctx) return setFailed(true);
    ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onDone(blob);
        else setFailed(true);
      },
      "image/jpeg",
      PHOTO_CROP_JPEG_QUALITY,
    );
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex flex-col bg-media text-on-media">
      <div className="flex flex-col gap-1 px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <h2 className="text-title font-semibold">{title}</h2>
        <p className="text-small opacity-80">{failed ? "No pudimos abrir esta foto. Prueba con otra." : "Arrastra para moverla. Pellizca con dos dedos para acercar."}</p>
      </div>
      <div ref={areaRef} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
        {frame ? (
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            style={{ width: frame.w, height: frame.h }}
            className={`relative touch-none select-none overflow-hidden bg-black shadow-[0_0_0_9999px_rgb(0_0_0/0.6)] ${round ? "rounded-full" : "rounded-md"}`}
          >
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob being framed, not a served image
              <img
                ref={imgRef}
                src={url}
                alt=""
                draggable={false}
                onLoad={(e) => {
                  const size = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
                  if (size.w === 0 || size.h === 0) return setFailed(true);
                  setImage(size);
                  setCrop(initialCrop(size));
                }}
                onError={() => setFailed(true)}
                style={box ? { left: box.left, top: box.top, width: box.width, height: box.height } : { opacity: 0 }}
                className="pointer-events-none absolute max-w-none"
              />
            ) : null}
            <span aria-hidden className={`pointer-events-none absolute inset-0 border-2 border-white/80 ${round ? "rounded-full" : "rounded-md"}`} />
          </div>
        ) : null}
      </div>
      <div className="flex gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-md border border-white/40 text-body font-medium">
          Cancelar
        </button>
        <button
          type="button"
          onClick={done}
          disabled={!ready || saving || failed}
          className="h-12 flex-1 rounded-md bg-accent text-body font-medium text-on-accent disabled:opacity-50"
        >
          {saving ? "Guardando…" : confirmLabel}
        </button>
      </div>
    </div>,
    document.body,
  );
}
