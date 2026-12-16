"use client";

import { Check, LockSimple, Swatches, Warning } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { setColor } from "@/app/theme-actions";
import { COLORS, COLOR_LABEL, COLOR_NAME, FREE_COLORS, nextColor, type Color } from "@/lib/theme";
import { CustomColorPicker, clearCustomColor } from "@/components/CustomColorPicker";
import { useNativeShell } from "@/components/NativeShell";
import { commitLookChange, writeLookPrefs } from "@/lib/look-prefs";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Applies + localStorage always. Online: cookies. Network/offline: keeps the choice (no revert).
 * Server refusal: reverts unless a later choice already replaced it.
 */
export async function commitColor(
  next: Color,
  previous: Color,
  {
    apply,
    save,
    current,
    persistLocal = (c: Color) => writeLookPrefs({ color: c, customHex: null }),
  }: {
    apply: (c: Color) => void;
    save: (c: Color) => Promise<Result>;
    current?: () => Color;
    persistLocal?: (c: Color) => void;
  },
): Promise<Result> {
  const r = await commitLookChange({
    next,
    previous,
    apply,
    persistLocal,
    saveRemote: save,
    stillCurrent: () => !current || current() === next,
  });
  if (r.ok) return { ok: true };
  return { ok: false, error: r.error };
}

/**
 * Ajustes > Preferencias > Color. Seventeen swatches in a six-column grid (a radio group). Each swatch carries `data-color`,
 * which scopes the accent tokens (tokens.css), so it paints its colour as it looks in the current
 * mode with no hex here. The selected one is marked by a check and an ink ring, never colour alone.
 */
export function ColorRow({
  initial,
  hasPlus = false,
  custom: initialCustom = null,
  saved = [],
}: {
  initial: Color;
  hasPlus?: boolean;
  /** The custom colour in use (`#rrggbb`), or null while a named one is. */
  custom?: string | null;
  /** Custom colours kept on this device. */
  saved?: readonly string[];
}) {
  const native = useNativeShell();
  const [color, setColorState] = useState<Color>(initial);
  const [custom, setCustom] = useState<string | null>(initialCustom);
  const [error, setError] = useState<string | null>(null);
  const shown = useRef<Color>(initial);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Not wrapped in a transition on purpose: the optimistic state must commit at once, even while an
  // earlier save is still in flight (React batches transition updates until the pending action ends).
  function choose(next: Color) {
    if (next === color && !custom) return;
    if (!hasPlus && !FREE_COLORS.includes(next)) {
      setError("Este color está disponible con Kizuna Plus.");
      return;
    }
    const previous = color;
    setError(null);
    // a named colour replaces a custom one (the server drops its cookie in the same save)
    setCustom(null);
    void commitColor(next, previous, {
      apply: (c) => {
        shown.current = c;
        setColorState(c);
        clearCustomColor(c);
      },
      save: setColor,
      current: () => shown.current,
    }).then((r) => {
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 pb-4 pt-3.5">
      <div className="flex items-center gap-3">
        <Swatches size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
        <span className="text-body text-ink">Color</span>
        <span className="ml-auto text-small text-muted" aria-live="polite">
          {custom ? "Personalizado" : COLOR_LABEL[color]}
        </span>
      </div>
      <div role="radiogroup" aria-label="Color" className="-mx-1.5 grid grid-cols-6 justify-items-center gap-y-1">
        {COLORS.map((c, i) => {
          const selected = c === color && !custom;
          const locked = !hasPlus && !FREE_COLORS.includes(c) && !selected;
          return (
            <button
              key={c}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={locked}
              aria-label={`${COLOR_NAME[c]}${locked ? ", Kizuna Plus" : ""}`}
              tabIndex={selected || (custom && i === 0) ? 0 : -1}
              data-color-option={c}
              onClick={() => choose(c)}
              onKeyDown={(e) => {
                const n = nextColor(color, e.key);
                if (!n) return;
                e.preventDefault();
                choose(n);
                refs.current[COLORS.indexOf(n)]?.focus();
              }}
              className={`grid size-11 shrink-0 place-items-center rounded-full border-2 ${
                selected ? "border-ink" : "border-transparent"
              }`}
            >
              <span data-color={c} className="grid size-7 place-items-center rounded-full bg-accent text-on-accent">
                {locked ? <LockSimple size={14} weight="light" aria-hidden /> : selected ? <Check size={20} weight="light" data-selected-mark="" aria-hidden /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <CustomColorPicker
        active={custom}
        initialSaved={saved}
        hasPlus={hasPlus}
        onError={setError}
        onActive={(hex) => {
          setCustom(hex);
          if (!hex) clearCustomColor(shown.current);
        }}
      />
      {!hasPlus ? (
        <p className="text-small text-muted">
          13 colores más y tu color personalizado con {native ? <a href="kizuna://app/premium" className="text-accent underline underline-offset-4">Kizuna Plus</a> : "Kizuna Plus en la app Android"}.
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
