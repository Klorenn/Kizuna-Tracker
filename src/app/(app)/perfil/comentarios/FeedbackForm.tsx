"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { submitFeedback, type FeedbackFormState } from "./actions";

const KINDS = [
  { value: "bug", label: "Problema" },
  { value: "idea", label: "Idea" },
] as const;

const initial: FeedbackFormState = { status: "idle" };

export function FeedbackForm() {
  const [state, action, pending] = useActionState(submitFeedback, initial);
  const [body, setBody] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "ok") {
      formRef.current?.reset();
      setBody("");
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <fieldset className="flex gap-2">
        <legend className="section-label mb-2 text-muted">Tipo</legend>
        {KINDS.map((k, i) => (
          <label
            key={k.value}
            className="flex h-12 flex-1 cursor-pointer items-center justify-center rounded-md border border-outline-strong bg-surface text-body text-ink has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
          >
            <input type="radio" name="kind" value={k.value} defaultChecked={i === 0} className="sr-only" />
            {k.label}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="feedback-body" className="section-label text-muted">
          Cuéntanos
        </label>
        <textarea
          id="feedback-body"
          name="body"
          rows={6}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-md border border-outline-strong bg-field p-3 text-body text-ink"
        />
        <p className="text-right text-small text-muted" aria-live="off">
          {body.length}/2000
        </p>
      </div>

      {state.status !== "idle" && state.message ? (
        <p role={state.status === "error" ? "alert" : "status"} className={`text-small ${state.status === "error" ? "text-alert" : "text-ink"}`}>
          {state.message}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Enviar"}
      </Button>
    </form>
  );
}
