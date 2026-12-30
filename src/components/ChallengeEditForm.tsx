"use client";

import { Minus, Plus, Receipt, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateChallenge } from "@/app/(app)/retos/actions";
import type { Frequency } from "@/domain/types";
import {
  MAX_WEEKS,
  STAKE_CATEGORIES,
  validateChallengeTerms,
  type StakeCategory,
} from "@/lib/challenge-form";
import { assertOnline } from "@/lib/offline-copy";
import { editStakeLine, fineText, noteFor, stakeView, typedFine } from "./challenge-form-logic";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Segmented } from "./ui/Segmented";

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const btn =
    "inline-flex size-11 items-center justify-center rounded-full border border-outline-strong bg-surface text-ink disabled:opacity-40";
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <p className="flex-1 text-body text-ink">{label}</p>
      <button type="button" className={btn} aria-label={`Menos: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus size={20} weight="light" aria-hidden />
      </button>
      <p aria-live="polite" className="min-w-4 text-center font-mono text-[15px] font-medium text-ink">
        {value}
      </p>
      <button type="button" className={btn} aria-label={`Más: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus size={20} weight="light" aria-hidden />
      </button>
    </div>
  );
}

export function ChallengeEditForm({
  id,
  otherName,
  frequency,
  weeks,
  minWeeks,
  fineAmount,
  stakeNote,
  stakeCategory,
  frequencyLocked,
  severalItems,
  doneHref,
}: {
  id: string;
  otherName: string;
  frequency: Frequency;
  weeks: number;
  minWeeks: number;
  fineAmount: number;
  stakeNote: string;
  stakeCategory: StakeCategory;
  /** Closed periods keep their old grid, so daily/weekly stays put. */
  frequencyLocked: boolean;
  severalItems: boolean;
  doneHref: string;
}) {
  const [type, setType] = useState<"daily" | "weekly">(frequency.type === "daily" ? "daily" : "weekly");
  const [target, setTarget] = useState(frequency.type === "weekly" ? frequency.target : 4);
  const [duration, setDuration] = useState(Math.max(weeks, minWeeks));
  const [category, setCategory] = useState<StakeCategory>(stakeCategory);
  const [fine, setFine] = useState(fineAmount > 0 ? String(fineAmount) : "");
  const [note, setNote] = useState(stakeNote);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();

  const stake = stakeView(category, fine, note);
  const { fields, written, preset, noteLabel } = stake;
  const nextFrequency = type === "daily" ? ({ type: "daily" } as const) : ({ type: "weekly", target } as const);
  const valid = validateChallengeTerms({
    frequency: nextFrequency,
    weeks: duration,
    fineAmount: fields.fineAmount,
    stakeNote: fields.stakeNote,
    stake: fields.stake,
  }).ok;
  const who = otherName.split(" ")[0] || "tu amigo";
  const floor = Math.min(MAX_WEEKS, Math.max(1, minWeeks));

  function chooseStake(next: StakeCategory) {
    if (next === category) return;
    setCategory(next);
    setNote(noteFor(next, note));
  }

  function submit() {
    if (!assertOnline(setError)) return;
    start(async () => {
      setError(null);
      const r = await updateChallenge({
        id,
        frequency: nextFrequency,
        weeks: duration,
        fineAmount: fields.fineAmount,
        stakeNote: fields.stakeNote,
        stake: fields.stake,
      });
      if (r.ok) router.replace(doneHref);
      else setError(r.error);
    });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Frecuencia</p>
        {frequencyLocked ? (
          <p className="text-body text-ink">
            {type === "weekly" ? "Semanal" : "Diario"}. Ya hay períodos cerrados, así que eso se queda.
          </p>
        ) : (
          <Segmented
            label="Frecuencia"
            value={type}
            onChange={setType}
            options={[
              { value: "daily", label: "Diario" },
              { value: "weekly", label: "Semanal" },
            ]}
          />
        )}
        {type === "weekly" ? <Stepper label="Veces por semana" value={target} min={1} max={7} onChange={setTarget} /> : null}
        <Stepper label="Duración en semanas" value={duration} min={floor} max={MAX_WEEKS} onChange={setDuration} />
        {severalItems ? (
          <p className="text-small text-muted">Los días por semana pasan a valer para los sub-retos que siguen abiertos.</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Si no cumples</p>
        <Segmented
          label="Si no cumples"
          fit="content"
          value={category}
          onChange={chooseStake}
          options={STAKE_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
        />
        {category === "money" ? (
          <Input
            label="Multa por falla (CLP)"
            name="fine"
            prefix="$"
            inputMode="numeric"
            autoComplete="off"
            placeholder="2.500"
            value={fineText(fine)}
            onChange={(e) => setFine(typedFine(e.target.value, fine))}
            helper={fields.fineAmount > 0 ? `Si no cumples, le debes ${stake.fineShown} a ${who}.` : undefined}
          />
        ) : null}
        {written ? (
          <Input
            label={noteLabel}
            name="stake"
            autoComplete="off"
            maxLength={80}
            placeholder={preset ?? "Escribe la consecuencia"}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 80))}
            helper="Se anota en el reto y no entra en Deudas."
          />
        ) : null}
      </div>

      <div className="flex items-start gap-3 rounded-md bg-field px-4 py-3">
        <Receipt size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
        <p className="flex-1 text-small text-ink">
          {editStakeLine(category, stake)}{" "}
          Las deudas ya anotadas se quedan como están. Esto vale para lo que todavía no se cerró. La app solo lo anota; no cobra ni paga.
        </p>
      </div>

      {error ? (
        <p role="alert" className="flex items-start gap-[6px] text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={!valid || busy}>
        {busy ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}
