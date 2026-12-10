"use client";

import { useEffect, useId, useReducer, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { confirmStep } from "@/lib/admin/confirm";

const btn =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md px-4 text-body font-medium transition-colors duration-[120ms] sm:w-auto";
const STYLE = {
  danger: `${btn} border border-alert bg-surface text-alert-text hover:bg-alert-soft`,
  secondary: `${btn} border border-outline-strong bg-surface text-ink hover:bg-field`,
  dangerSolid: `${btn} bg-alert-text text-surface hover:opacity-90`,
  ghost: `${btn} text-ink hover:bg-field`,
};

/**
 * Destructive submit in two steps, placed inside a server-action <form>. The first click only reveals the question;
 * the hidden confirm=on field exists only in the second step, so the server's confirm check still decides.
 * Focus moves to the confirm button; Escape or Cancelar collapse it and return focus to the trigger.
 */
export function ConfirmSubmit({
  trigger,
  question,
  detail,
  confirmLabel,
  triggerTone = "danger",
  initialOpen = false,
}: {
  trigger: string;
  question: string;
  detail?: string;
  confirmLabel: string;
  triggerTone?: "danger" | "secondary";
  /** Render the second step directly (tests). */
  initialOpen?: boolean;
}) {
  const [state, dispatch] = useReducer(confirmStep, { open: initialOpen, focus: null });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (state.focus === "confirm") confirmRef.current?.focus();
    if (state.focus === "trigger") triggerRef.current?.focus();
  }, [state]);

  function open(e: MouseEvent<HTMLButtonElement>) {
    // Ask the browser to flag empty required fields (e.g. the suspend reason) before asking for confirmation.
    if (e.currentTarget.form && !e.currentTarget.form.reportValidity()) return;
    dispatch("open");
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      dispatch("escape");
    }
  }

  return (
    <div aria-live="polite" className="w-full">
      {state.open ? (
        <div
          role="group"
          aria-labelledby={`${id}-q`}
          onKeyDown={onKeyDown}
          className="flex flex-col gap-3 rounded-md border border-alert/40 bg-alert-soft/50 p-3"
        >
          <div>
            <p id={`${id}-q`} className="text-body font-semibold text-ink">
              {question}
            </p>
            {detail ? <p className="mt-0.5 text-small text-muted">{detail}</p> : null}
          </div>
          <input type="hidden" name="confirm" value="on" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button ref={confirmRef} type="submit" className={STYLE.dangerSolid}>
              {confirmLabel}
            </button>
            <button type="button" onClick={() => dispatch("cancel")} className={STYLE.ghost}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button ref={triggerRef} type="button" aria-expanded="false" onClick={open} className={STYLE[triggerTone]}>
          {trigger}
        </button>
      )}
    </div>
  );
}
