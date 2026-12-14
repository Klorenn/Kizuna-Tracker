"use client";

import { Check, ImageSquare, LockSimple, Warning } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { setBackground } from "@/app/theme-actions";
import { applyBackgroundPhoto, readBackgroundPhoto } from "@/components/BackgroundPhoto";
import { useNativeShell } from "@/components/NativeShell";
import {
  BACKGROUNDS,
  BACKGROUND_LABEL,
  BACKGROUND_PHOTO_COMPRESSION,
  BACKGROUND_PHOTO_KEY,
  FREE_BACKGROUNDS,
  isFreeBackground,
  isPhotoDataUrl,
  type Background,
} from "@/lib/background";

const GENERIC_ERROR = "No pudimos guardar el fondo. Inténtalo de nuevo.";
const PLUS_ONLY = "Este fondo está disponible con Kizuna Plus.";
const PHOTO_FAILED = "No pudimos usar esa foto. Prueba con otra.";
const PLUS_COUNT = BACKGROUNDS.length - FREE_BACKGROUNDS.length - 1;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Ajustes > Preferencias > Fondo. A tile per background, each painting itself with `data-bg-preview`
 * (same CSS as the page). Applied at once and then saved; a refused save puts the previous one back.
 * "Tu foto" (Plus) opens the gallery: the photo is shrunk and kept on this device only.
 */
export function BackgroundRow({ initial, hasPlus = false }: { initial: Background; hasPlus?: boolean }) {
  const native = useNativeShell();
  const [bg, setBg] = useState<Background>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = useRef<Background>(initial);
  const fileRef = useRef<HTMLInputElement>(null);

  function apply(next: Background) {
    shown.current = next;
    setBg(next);
    document.documentElement.dataset.bg = next;
    if (next === "foto") applyBackgroundPhoto(readBackgroundPhoto());
  }

  async function commit(next: Background) {
    const previous = shown.current;
    setError(null);
    apply(next);
    let result: { ok: true } | { ok: false; error: string };
    try {
      result = await setBackground(next);
    } catch {
      result = { ok: false, error: GENERIC_ERROR };
    }
    if (!result.ok) {
      // a later choice already replaced `next`: leave what is shown
      if (shown.current === next) apply(previous);
      setError(result.error);
    }
  }

  function choose(next: Background) {
    if (!hasPlus && !isFreeBackground(next)) return setError(PLUS_ONLY);
    // the photo tile always opens the gallery: tapping it again changes the photo
    if (next === "foto") return fileRef.current?.click();
    if (next !== bg) void commit(next);
  }

  async function savePhoto(file: File) {
    setBusy(true);
    setError(null);
    try {
      const { default: imageCompression } = await import("browser-image-compression");
      const small = await imageCompression(file, { ...BACKGROUND_PHOTO_COMPRESSION });
      const dataUrl = await readAsDataUrl(small);
      if (!isPhotoDataUrl(dataUrl)) throw new Error("not an image");
      window.localStorage.setItem(BACKGROUND_PHOTO_KEY, dataUrl);
      await commit("foto");
    } catch {
      setError(PHOTO_FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 pb-4 pt-3.5">
      <div className="flex items-center gap-3">
        <ImageSquare size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
        <span className="text-body text-ink">Fondo</span>
        <span className="ml-auto text-small text-muted" aria-live="polite">
          {busy ? "Preparando la foto…" : BACKGROUND_LABEL[bg]}
        </span>
      </div>
      <div role="radiogroup" aria-label="Fondo" className="grid grid-cols-3 gap-2">
        {BACKGROUNDS.map((b) => {
          const selected = b === bg;
          const locked = !hasPlus && !isFreeBackground(b) && !selected;
          return (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={locked}
              aria-label={`${BACKGROUND_LABEL[b]}${locked ? ", Kizuna Plus" : ""}`}
              disabled={busy}
              data-bg-option={b}
              onClick={() => choose(b)}
              className="flex flex-col items-center gap-1 disabled:opacity-60"
            >
              <span
                data-bg-preview={b}
                className={`bg-preview relative grid h-16 w-full place-items-center overflow-hidden rounded-md border-2 text-ink ${
                  selected ? "border-ink" : "border-line"
                }`}
              >
                {locked ? (
                  <LockSimple size={18} weight="light" aria-hidden />
                ) : selected ? (
                  <Check size={20} weight="light" aria-hidden />
                ) : b === "foto" ? (
                  <ImageSquare size={20} weight="light" aria-hidden />
                ) : null}
              </span>
              <span className="text-small text-muted">{BACKGROUND_LABEL[b]}</span>
            </button>
          );
        })}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void savePhoto(file);
        }}
      />
      {bg === "foto" ? (
        <p className="text-small text-muted">Tu foto se guarda solo en este teléfono. Toca Tu foto para cambiarla.</p>
      ) : null}
      {!hasPlus ? (
        <p className="text-small text-muted">
          {PLUS_COUNT} fondos más y tu propia foto con{" "}
          {native ? (
            <a href="kizuna://app/premium" className="text-accent underline underline-offset-4">
              Kizuna Plus
            </a>
          ) : (
            "Kizuna Plus en la app Android"
          )}
          .
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-small text-ink">
          <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
