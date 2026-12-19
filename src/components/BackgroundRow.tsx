"use client";

import { Check, ImageSquare, LockSimple, Warning } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { setBackground, setBackgroundStrength, setSurface } from "@/app/theme-actions";
import {
  applyBackgroundPhoto,
  applyPhotoFrame,
  readBackgroundPhoto,
  savePhotoFrame,
} from "@/components/BackgroundPhoto";
import { usePhotoPicker } from "@/components/PhotoPicker";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useNativeShell } from "@/components/NativeShell";
import {
  BACKGROUNDS,
  BACKGROUND_GROUPS,
  BACKGROUND_LABEL,
  BACKGROUND_NAME,
  BACKGROUND_PHOTO_HINT,
  BACKGROUND_PHOTO_KEY,
  BACKGROUND_LEVELS,
  FREE_BACKGROUNDS,
  DEFAULT_PHOTO_FRAME,
  FREE_BACKGROUND_LEVEL,
  backgroundVars,
  SURFACE_LABEL,
  SURFACE_LEVELS,
  surfaceAttr,
  surfaceVars,
  isFreeBackground,
  isPhotoDataUrl,
  type Background,
  type BackgroundLevel,
  type SurfaceLevel,
} from "@/lib/background";
import { commitLookChange, writeLookPrefs } from "@/lib/look-prefs";

type Saved = { ok: true } | { ok: false; error: string };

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
 * Apply + localStorage always. Online: cookies. Network/offline: keep the choice (no revert).
 * Server refusal (Plus, …): revert. Returns the message to show, or null.
 */
export async function commitBackgroundPref<T>(
  next: T,
  shown: { current: T },
  apply: (v: T) => void,
  persistLocal: (v: T) => void,
  save: (v: T) => Promise<Saved>,
): Promise<string | null> {
  const previous = shown.current;
  const r = await commitLookChange({
    next,
    previous,
    apply,
    persistLocal,
    saveRemote: save,
    stillCurrent: () => shown.current === next,
  });
  if (r.ok) return null;
  return r.reverted ? r.error : null;
}

/** A labelled range input with its current value at the end. */
function Slider({
  label,
  value,
  min,
  max,
  step,
  shown,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  shown: string;
  onChange: (v: number) => void;
  hideLabel?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <span className={hideLabel ? "sr-only" : "w-20 shrink-0 text-small text-ink"}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 min-w-0 flex-1 accent-(--color-accent)"
      />
      <span className="w-24 shrink-0 text-right text-small tabular-nums text-muted">{shown}</span>
    </label>
  );
}

/**
 * Ajustes > Preferencias > Fondo. Gallery sheet: two tabs, Predeterminados (catalog) and Subir
 * (own photo), then strength and surface. The photo is shrunk and kept on this device only.
 */
export function BackgroundRow({
  initial,
  initialStrength = 80,
  initialSurface = 0,
  hasPlus = false,
}: {
  initial: Background;
  initialStrength?: BackgroundLevel;
  initialSurface?: SurfaceLevel;
  hasPlus?: boolean;
}) {
  const native = useNativeShell();
  const [bg, setBg] = useState<Background>(initial);
  const [strength, setStrength] = useState<BackgroundLevel>(initialStrength);
  const [surface, setSurfaceState] = useState<SurfaceLevel>(initialSurface);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shownBg = useRef<Background>(initial);
  const shownStrength = useRef<BackgroundLevel>(initialStrength);
  const shownSurface = useRef<SurfaceLevel>(initialSurface);

  function applyBg(next: Background) {
    shownBg.current = next;
    setBg(next);
    document.documentElement.dataset.bg = next;
    if (next === "foto") applyBackgroundPhoto(readBackgroundPhoto());
  }
  function applyStrength(next: BackgroundLevel) {
    shownStrength.current = next;
    setStrength(next);
    for (const [name, value] of Object.entries(backgroundVars(next))) document.documentElement.style.setProperty(name, value);
  }
  function applySurface(next: SurfaceLevel) {
    shownSurface.current = next;
    setSurfaceState(next);
    const root = document.documentElement;
    root.dataset.surface = surfaceAttr(next);
    for (const [name, value] of Object.entries(surfaceVars(next))) root.style.setProperty(name, value);
  }

  // the photo is framed to this screen's own shape, so what you frame is what you get
  const picker = usePhotoPicker({
    title: "Tu foto de fondo",
    aspect: () => window.innerWidth / window.innerHeight,
    outWidth: 1080,
    onPhoto: (photo) => void savePhoto(photo),
  });

  const [gallery, setGallery] = useState(false);
  const [galleryTab, setGalleryTab] = useState<"presets" | "upload">(initial === "foto" ? "upload" : "presets");
  // the category shown in the gallery: the one that holds the current background until another is picked
  const [group, setGroup] = useState<string | null>(null);
  const shownGroup =
    BACKGROUND_GROUPS.find((g) => g.label === group) ?? BACKGROUND_GROUPS.find((g) => g.items.includes(bg)) ?? BACKGROUND_GROUPS[0];

  function choose(next: Background) {
    if (!hasPlus && !isFreeBackground(next)) return setError(PLUS_ONLY);
    // the photo tile always opens the gallery: tapping it again changes the photo
    if (next === "foto") {
      setGallery(false);
      return picker.open();
    }
    if (next === bg) return;
    setError(null);
    void commitBackgroundPref(next, shownBg, applyBg, (v) => writeLookPrefs({ background: v }), setBackground).then(setError);
  }
  function chooseStrength(next: BackgroundLevel) {
    if (!hasPlus && next > FREE_BACKGROUND_LEVEL) return setError(STRENGTH_PLUS_ONLY);
    if (next === strength) return;
    setError(null);
    void commitBackgroundPref(next, shownStrength, applyStrength, (v) => writeLookPrefs({ strength: v }), setBackgroundStrength).then(setError);
  }
  function chooseSurface(next: SurfaceLevel) {
    if (!hasPlus && next > 0) return setError(SURFACE_PLUS_ONLY);
    if (next === surface) return;
    setError(null);
    void commitBackgroundPref(next, shownSurface, applySurface, (v) => writeLookPrefs({ surface: v }), setSurface).then(setError);
  }

  // the framed JPEG from the picker: already the shape of this screen, so it sits centred and unzoomed
  async function savePhoto(photo: Blob) {
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await readAsDataUrl(photo);
      if (!isPhotoDataUrl(dataUrl)) throw new Error("not an image");
      window.localStorage.setItem(BACKGROUND_PHOTO_KEY, dataUrl);
      savePhotoFrame(DEFAULT_PHOTO_FRAME);
      applyPhotoFrame(DEFAULT_PHOTO_FRAME);
      setError(await commitBackgroundPref("foto", shownBg, applyBg, (v) => writeLookPrefs({ background: v }), setBackground));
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
      <div className="flex items-center gap-3">
        <span data-bg-preview={bg} className="bg-preview relative h-14 w-20 shrink-0 overflow-hidden rounded-md border-2 border-line" aria-hidden />
        <Button variant="secondary" onClick={() => setGallery(true)} disabled={busy}>
          Cambiar fondo
        </Button>
      </div>
      {bg === "foto" ? (
        <p className="text-small text-muted">Tu foto se guarda solo en este teléfono.</p>
      ) : null}
      {picker.ui}
      {/* the whole catalogue lives in its own sheet: one category at a time, so settings stay short */}
      <Sheet open={gallery} title="Elige un fondo" onClose={() => setGallery(false)} tall>
        <div role="tablist" aria-label="Tipo de fondo" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={galleryTab === "presets"}
            onClick={() => setGalleryTab("presets")}
            className={`inline-flex h-11 items-center justify-center rounded-md text-body font-medium ${
              galleryTab === "presets" ? "bg-accent text-on-accent" : "bg-field text-ink"
            }`}
          >
            Predeterminados
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={galleryTab === "upload"}
            onClick={() => setGalleryTab("upload")}
            className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-md text-body font-medium ${
              galleryTab === "upload" ? "bg-accent text-on-accent" : "bg-field text-ink"
            }`}
          >
            Subir
            {hasPlus ? null : lock}
          </button>
        </div>

        {galleryTab === "upload" ? (
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            disabled={busy}
            aria-pressed={bg === "foto"}
            aria-label={bg === "foto" ? "Cambiar tu foto de fondo" : `Subir tu foto${!hasPlus ? ", Kizuna Plus" : ""}`}
            onClick={() => choose("foto")}
          >
            {bg === "foto" ? (
              <Check size={20} weight="bold" aria-hidden />
            ) : !hasPlus ? (
              <LockSimple size={20} weight="light" aria-hidden />
            ) : (
              <ImageSquare size={20} weight="light" aria-hidden />
            )}
            {bg === "foto" ? "Cambiar tu foto" : "Subir tu foto"}
          </Button>
          <p className="text-small text-muted">{BACKGROUND_PHOTO_HINT}</p>
        </div>
        ) : (
        <div className="flex flex-col gap-2">
          <div role="tablist" aria-label="Categorías de fondo" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
            {BACKGROUND_GROUPS.map((g) => {
              const on = g.label === shownGroup.label;
              return (
                <button
                  key={g.label}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setGroup(g.label)}
                  className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-small font-medium ${
                    on ? "bg-accent text-on-accent" : "bg-field text-ink"
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
          <div role="radiogroup" aria-label={`Fondo: ${shownGroup.label}`} className="grid grid-cols-3 gap-2">
            {shownGroup.items.map((b) => {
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
                    {locked || selected ? (
                      <span className="relative z-10 grid size-7 place-items-center rounded-full bg-surface text-ink shadow-card">
                        {locked ? (
                          <LockSimple size={14} weight="light" aria-hidden />
                        ) : (
                          <Check size={16} weight="bold" aria-hidden />
                        )}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-small text-muted">{BACKGROUND_LABEL[b]}</span>
                </button>
              );
            })}
          </div>
          {shownGroup.credit ? <p className="text-small text-muted">{shownGroup.credit}</p> : null}
        </div>
        )}

        <div className="flex flex-col gap-1.5">
          <p className="section-label text-muted">Cuánto se ve el fondo</p>
          <Slider
            label="Cuánto se ve el fondo"
            value={strength}
            min={BACKGROUND_LEVELS[0]}
            max={BACKGROUND_LEVELS[BACKGROUND_LEVELS.length - 1]}
            step={BACKGROUND_LEVELS[1] - BACKGROUND_LEVELS[0]}
            shown={`${strength}%`}
            onChange={(v) => chooseStrength(v as BackgroundLevel)}
            hideLabel
          />
          {hasPlus ? null : (
            <p className="text-small text-muted">Hasta {FREE_BACKGROUND_LEVEL}% es gratis; más arriba, con Kizuna Plus.</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="section-label flex items-center gap-1.5 text-muted">
            Transparencia de botones y tarjetas
            {hasPlus ? null : lock}
          </p>
          <Slider
            label="Transparencia de botones y tarjetas"
            value={surface}
            min={SURFACE_LEVELS[0]}
            max={SURFACE_LEVELS[SURFACE_LEVELS.length - 1]}
            step={SURFACE_LEVELS[1] - SURFACE_LEVELS[0]}
            shown={surface === 0 ? SURFACE_LABEL[0] : `${SURFACE_LABEL[surface]} · ${surface}%`}
            onChange={(v) => chooseSurface(v as SurfaceLevel)}
            hideLabel
          />
          <p className="text-small text-muted">Cuanto más alto, más se ve el fondo a través de tarjetas y botones.</p>
        </div>

        {error ? (
          <p role="alert" className="flex items-center gap-1 text-small text-ink">
            <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
            {error}
          </p>
        ) : null}

        <Button onClick={() => setGallery(false)}>Listo</Button>
      </Sheet>

      {!hasPlus ? (
        <p className="text-small text-muted">
          {PLUS_COUNT} fondos más (abstractos, minimalistas, motivos y grabados japoneses), tu propia foto, la intensidad máxima y la transparencia de botones y tarjetas con{" "}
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
      {!gallery && error ? (
        <p role="alert" className="flex items-center gap-1 text-small text-ink">
          <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
