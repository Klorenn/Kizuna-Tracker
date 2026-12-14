"use client";

import { Check, ImageSquare, LockSimple, Warning } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { setBackground, setBackgroundStrength, setSurface } from "@/app/theme-actions";
import { applyBackgroundPhoto, readBackgroundPhoto } from "@/components/BackgroundPhoto";
import { useNativeShell } from "@/components/NativeShell";
import { Segmented } from "@/components/ui/Segmented";
import {
  BACKGROUNDS,
  BACKGROUND_GROUPS,
  BACKGROUND_LABEL,
  BACKGROUND_NAME,
  BACKGROUND_PHOTO_COMPRESSION,
  BACKGROUND_PHOTO_KEY,
  BACKGROUND_STRENGTHS,
  BACKGROUND_STRENGTH_LABEL,
  FREE_BACKGROUNDS,
  FREE_BACKGROUND_STRENGTHS,
  FREE_SURFACES,
  SURFACES,
  SURFACE_LABEL,
  isFreeBackground,
  isPhotoDataUrl,
  type Background,
  type BackgroundStrength,
  type Surface,
} from "@/lib/background";

type Saved = { ok: true } | { ok: false; error: string };

const GENERIC_ERROR = "No pudimos guardar el cambio. Inténtalo de nuevo.";
const PLUS_ONLY = "Este fondo está disponible con Kizuna Plus.";
const STRENGTH_PLUS_ONLY = "La intensidad máxima está disponible con Kizuna Plus.";
const SURFACE_PLUS_ONLY = "Los botones translúcidos están disponibles con Kizuna Plus.";
const PHOTO_FAILED = "No pudimos usar esa foto. Prueba con otra.";
const PLUS_COUNT = BACKGROUNDS.length - FREE_BACKGROUNDS.length - 1;

const lock = <LockSimple size={14} weight="light" aria-hidden />;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * One look setting: shown at once (`apply`), then saved. A refused or failed save puts the previous
 * value back, unless a later choice already replaced it. Returns the message to show, or null.
 */
async function commit<T>(
  next: T,
  shown: { current: T },
  apply: (v: T) => void,
  save: (v: T) => Promise<Saved>,
): Promise<string | null> {
  const previous = shown.current;
  apply(next);
  let result: Saved;
  try {
    result = await save(next);
  } catch {
    result = { ok: false, error: GENERIC_ERROR };
  }
  if (result.ok) return null;
  if (shown.current === next) apply(previous);
  return result.error;
}

/**
 * Ajustes > Preferencias > Fondo. A tile per background, in sections, each painting itself with
 * `data-bg-preview` (same CSS as the page); then how strong it is painted and whether cards and
 * buttons let it show through. "Tu foto" (Plus) opens the gallery: the photo is shrunk and kept on
 * this device only.
 */
export function BackgroundRow({
  initial,
  initialStrength = "normal",
  initialSurface = "solida",
  hasPlus = false,
}: {
  initial: Background;
  initialStrength?: BackgroundStrength;
  initialSurface?: Surface;
  hasPlus?: boolean;
}) {
  const native = useNativeShell();
  const [bg, setBg] = useState<Background>(initial);
  const [strength, setStrength] = useState<BackgroundStrength>(initialStrength);
  const [surface, setSurfaceState] = useState<Surface>(initialSurface);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shownBg = useRef<Background>(initial);
  const shownStrength = useRef<BackgroundStrength>(initialStrength);
  const shownSurface = useRef<Surface>(initialSurface);
  const fileRef = useRef<HTMLInputElement>(null);

  function applyBg(next: Background) {
    shownBg.current = next;
    setBg(next);
    document.documentElement.dataset.bg = next;
    if (next === "foto") applyBackgroundPhoto(readBackgroundPhoto());
  }
  function applyStrength(next: BackgroundStrength) {
    shownStrength.current = next;
    setStrength(next);
    document.documentElement.dataset.bgStrength = next;
  }
  function applySurface(next: Surface) {
    shownSurface.current = next;
    setSurfaceState(next);
    document.documentElement.dataset.surface = next;
  }

  function choose(next: Background) {
    if (!hasPlus && !isFreeBackground(next)) return setError(PLUS_ONLY);
    // the photo tile always opens the gallery: tapping it again changes the photo
    if (next === "foto") return fileRef.current?.click();
    if (next === bg) return;
    setError(null);
    void commit(next, shownBg, applyBg, setBackground).then(setError);
  }
  function chooseStrength(next: BackgroundStrength) {
    if (!hasPlus && !FREE_BACKGROUND_STRENGTHS.includes(next)) return setError(STRENGTH_PLUS_ONLY);
    if (next === strength) return;
    setError(null);
    void commit(next, shownStrength, applyStrength, setBackgroundStrength).then(setError);
  }
  function chooseSurface(next: Surface) {
    if (!hasPlus && !FREE_SURFACES.includes(next)) return setError(SURFACE_PLUS_ONLY);
    if (next === surface) return;
    setError(null);
    void commit(next, shownSurface, applySurface, setSurface).then(setError);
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
      setError(await commit<Background>("foto", shownBg, applyBg, setBackground));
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
      <div role="radiogroup" aria-label="Fondo" className="flex flex-col gap-3">
        {BACKGROUND_GROUPS.map((group) => (
          <div key={group.label} className="flex flex-col gap-1.5">
            <p className="section-label text-muted">{group.label}</p>
            <div className="grid grid-cols-3 gap-2">
              {group.items.map((b) => {
                const selected = b === bg;
                const locked = !hasPlus && !isFreeBackground(b) && !selected;
                return (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-disabled={locked}
                    aria-label={`${BACKGROUND_NAME[b]}${locked ? ", Kizuna Plus" : ""}`}
                    disabled={busy}
                    data-bg-option={b}
                    onClick={() => choose(b)}
                    className="flex flex-col items-center gap-1 disabled:opacity-60"
                  >
                    <span
                      data-bg-preview={b}
                      className={`bg-preview relative grid h-20 w-full place-items-center overflow-hidden rounded-md border-2 ${
                        selected ? "border-ink" : "border-line"
                      }`}
                    >
                      {locked || selected || b === "foto" ? (
                        <span className="relative z-10 grid size-7 place-items-center rounded-full bg-surface text-ink shadow-card">
                          {locked ? (
                            <LockSimple size={14} weight="light" aria-hidden />
                          ) : selected ? (
                            <Check size={16} weight="bold" aria-hidden />
                          ) : (
                            <ImageSquare size={16} weight="light" aria-hidden />
                          )}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-small text-muted">{BACKGROUND_LABEL[b]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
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

      <div className="flex flex-col gap-1.5">
        <p className="section-label text-muted">Intensidad del color</p>
        <Segmented
          label="Intensidad del color"
          value={strength}
          onChange={chooseStrength}
          options={BACKGROUND_STRENGTHS.map((s) => ({
            value: s,
            label: BACKGROUND_STRENGTH_LABEL[s],
            leading: !hasPlus && !FREE_BACKGROUND_STRENGTHS.includes(s) ? lock : undefined,
          }))}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="section-label text-muted">Botones y tarjetas</p>
        <Segmented
          label="Botones y tarjetas"
          value={surface}
          onChange={chooseSurface}
          options={SURFACES.map((s) => ({
            value: s,
            label: SURFACE_LABEL[s],
            leading: !hasPlus && !FREE_SURFACES.includes(s) ? lock : undefined,
          }))}
        />
        <p className="text-small text-muted">Translúcidos dejan ver el fondo a través de tarjetas y botones.</p>
      </div>

      {!hasPlus ? (
        <p className="text-small text-muted">
          {PLUS_COUNT} fondos más (seis japoneses), tu propia foto, la intensidad máxima y los botones translúcidos con{" "}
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
