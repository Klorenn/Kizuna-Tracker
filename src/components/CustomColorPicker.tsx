"use client";

import { Check, FloppyDisk, LockSimple, X } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { removeSavedColor, saveCustomColor, setCustomColor } from "@/app/theme-actions";
import { CUSTOM_COLOR, MAX_SAVED_COLORS, PALETTE_VARS, paletteFrom, parseHexColor, withSavedColor } from "@/lib/custom-color";
import { markLookDirty, writeLookPrefs } from "@/lib/look-prefs";
import { isOffline } from "@/lib/offline-queue";

const PLUS_ONLY = "El color personalizado está disponible con Kizuna Plus.";
const DEFAULT_PICK = "#22c55e";

type Saved = { ok: true } | { ok: false; error: string };

/** Paints a custom colour on this page at once: its palette as inline variables on <html>. */
export function applyCustomColor(hex: string) {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(paletteFrom(hex))) root.style.setProperty(name, value);
  root.dataset.color = CUSTOM_COLOR;
}

/** Back to a named colour: drops the inline palette so the stylesheet's own takes over. */
export function clearCustomColor(named: string) {
  const root = document.documentElement;
  for (const name of PALETTE_VARS) root.style.removeProperty(name);
  root.dataset.color = named;
}

/** Online cookie write; offline / network → pending (no revert). Server refusal → refused. */
async function tryRemote(save: () => Promise<Saved>): Promise<"ok" | "pending" | { refused: string }> {
  if (isOffline()) {
    markLookDirty();
    return "pending";
  }
  try {
    const r = await save();
    if (r.ok) return "ok";
    return { refused: r.error };
  } catch {
    markLookDirty();
    return "pending";
  }
}

/**
 * Ajustes > Color > Personalizado (Plus): pick any colour, use it, and keep favourites on this device.
 * `active` is the custom colour in use (null while a named one is). Tells the row through `onActive`
 * so the named swatches drop their check mark, and reports problems through `onError`.
 */
export function CustomColorPicker({
  active,
  initialSaved,
  hasPlus,
  onActive,
  onError,
}: {
  active: string | null;
  initialSaved: readonly string[];
  hasPlus: boolean;
  /** Called with the colour now in use, or null when applying it failed and `restore` ran. */
  onActive: (hex: string | null) => void;
  onError: (message: string | null) => void;
}) {
  const [pick, setPick] = useState(active ?? initialSaved[0] ?? DEFAULT_PICK);
  const [saved, setSaved] = useState<string[]>([...initialSaved]);
  const latest = useRef<string | null>(active);

  function use(hex: string) {
    if (!hasPlus) return onError(PLUS_ONLY);
    const previous = latest.current;
    onError(null);
    setPick(hex);
    latest.current = hex;
    applyCustomColor(hex);
    onActive(hex);
    writeLookPrefs({ customHex: hex });

    void tryRemote(() => setCustomColor(hex)).then((outcome) => {
      if (outcome === "ok" || outcome === "pending") return;
      if (latest.current !== hex) return;
      latest.current = previous;
      writeLookPrefs({ customHex: previous });
      if (previous) applyCustomColor(previous);
      onActive(previous);
      onError(outcome.refused);
    });
  }

  function save() {
    if (!hasPlus) return onError(PLUS_ONLY);
    onError(null);
    const previous = saved;
    const nextSaved = withSavedColor(saved, pick);
    setSaved(nextSaved);
    writeLookPrefs({ savedColors: nextSaved });

    void tryRemote(async () => {
      const r = await saveCustomColor(pick);
      if (r.ok) {
        setSaved(r.saved);
        writeLookPrefs({ savedColors: r.saved });
      }
      return r;
    }).then((outcome) => {
      if (outcome === "ok" || outcome === "pending") return;
      setSaved(previous);
      writeLookPrefs({ savedColors: previous });
      onError(outcome.refused);
    });
  }

  function remove(hex: string) {
    onError(null);
    const previous = saved;
    const nextSaved = saved.filter((c) => c !== hex);
    setSaved(nextSaved);
    writeLookPrefs({ savedColors: nextSaved });

    void tryRemote(async () => {
      const r = await removeSavedColor(hex);
      if (r.ok) {
        setSaved(r.saved);
        writeLookPrefs({ savedColors: r.saved });
      }
      return r;
    }).then((outcome) => {
      if (outcome === "ok" || outcome === "pending") return;
      setSaved(previous);
      writeLookPrefs({ savedColors: previous });
      onError(outcome.refused);
    });
  }

  const isSaved = saved.includes(pick);
  return (
    <div className="flex flex-col gap-2">
      <p className="section-label flex items-center gap-1.5 text-muted">
        Color personalizado
        {hasPlus ? null : <LockSimple size={13} weight="light" aria-label="Kizuna Plus" />}
      </p>
      <div className="flex items-center gap-2">
        <label className="relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-2 border-line">
          <span className="size-8 rounded-full" style={{ backgroundColor: pick }} />
          <input
            type="color"
            aria-label="Elegir un color"
            value={pick}
            disabled={!hasPlus}
            onClick={hasPlus ? undefined : () => onError(PLUS_ONLY)}
            // the native picker fires on every drag: show it at once, save when it settles (onBlur/change end)
            onChange={(e) => {
              const hex = parseHexColor(e.target.value);
              if (hex) setPick(hex);
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
        <span className="font-mono text-small uppercase text-muted">{pick}</span>
        <button
          type="button"
          onClick={() => use(pick)}
          aria-pressed={active === pick}
          className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-md border border-outline-strong bg-surface px-3 text-small font-medium text-ink"
        >
          {active === pick ? <Check size={16} weight="bold" aria-hidden /> : null}
          {active === pick ? "En uso" : "Usar"}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={isSaved}
          aria-label={isSaved ? "Color guardado" : "Guardar este color"}
          className="inline-flex size-10 items-center justify-center rounded-md border border-outline-strong bg-surface text-ink disabled:opacity-40"
        >
          <FloppyDisk size={18} weight="light" aria-hidden />
        </button>
      </div>
      {saved.length > 0 ? (
        <ul aria-label="Colores guardados" className="flex flex-wrap gap-2">
          {saved.map((hex) => (
            <li key={hex} className="relative">
              <button
                type="button"
                aria-label={`Usar el color guardado ${hex}`}
                aria-pressed={active === hex}
                onClick={() => use(hex)}
                className={`grid size-11 place-items-center rounded-full border-2 ${active === hex ? "border-ink" : "border-transparent"}`}
              >
                <span className="grid size-7 place-items-center rounded-full" style={{ backgroundColor: hex }}>
                  {active === hex ? <Check size={16} weight="bold" className="text-white mix-blend-difference" aria-hidden /> : null}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Quitar el color guardado ${hex}`}
                onClick={() => remove(hex)}
                className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border border-line bg-surface text-muted"
              >
                <X size={10} weight="bold" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small text-muted">Elige un color, toca Usar y guárdalo con el disquete. Caben {MAX_SAVED_COLORS}.</p>
      )}
    </div>
  );
}
