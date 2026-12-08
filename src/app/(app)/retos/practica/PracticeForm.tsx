"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { validatePracticeInput } from "@/domain/personal-challenge";
import { formatCLP } from "@/domain/ledger";
import {
  MAX_FINE,
  STAKE_CATEGORIES,
  STAKE_NOTE_PRESET,
  stakeFromCategory,
  type StakeCategory,
} from "@/lib/challenge-form";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Segmented } from "@/components/ui/Segmented";
import { cancelPractice, startPractice } from "./actions";

const WRITTEN: readonly StakeCategory[] = ["exercise", "food", "favor", "other"];

export function PracticeForm({ habits }: { habits: { id: string; name: string }[] }) {
  const router = useRouter();
  const [habitId, setHabitId] = useState(habits[0]?.id ?? "");
  const [target, setTarget] = useState("3");
  const [weeks, setWeeks] = useState("1");
  const [stakeCategory, setStakeCategory] = useState<StakeCategory>("money");
  const [fine, setFine] = useState("1000");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const typedFine = stakeCategory === "money" && fine ? Number(fine) : 0;
  const fields = stakeFromCategory(stakeCategory, typedFine, note);
  const written = WRITTEN.includes(stakeCategory);
  const preset = STAKE_NOTE_PRESET[stakeCategory];
  const ready = validatePracticeInput({
    habitId,
    target: Number(target),
    weeks: Number(weeks),
    fineAmount: fields.fineAmount,
    stakeNote: fields.stakeNote,
    stake: fields.stake,
  }).ok;

  function chooseStake(next: StakeCategory) {
    if (next === stakeCategory) return;
    setStakeCategory(next);
    const starter = STAKE_NOTE_PRESET[next];
    if (starter) setNote(starter);
    else if (next === "other") setNote("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !ready) return;
    setError(null);
    start(async () => {
      const r = await startPractice({
        habitId,
        target: Number(target),
        weeks: Number(weeks),
        fineAmount: fields.fineAmount,
        stakeNote: fields.stakeNote,
        stake: fields.stake,
      });
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-small text-muted">
        Hábito
        <select
          aria-label="Hábito"
          value={habitId}
          onChange={(e) => setHabitId(e.target.value)}
          className="h-12 rounded-md border border-outline-strong bg-paper px-3 text-body text-ink"
        >
          {habits.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <Input label="Días por semana" name="target" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} />
      <Input label="Semanas (1 a 4)" name="weeks" inputMode="numeric" value={weeks} onChange={(e) => setWeeks(e.target.value)} />
      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Si no cumples</p>
        <Segmented
          label="Si no cumples"
          fit="content"
          value={stakeCategory}
          onChange={chooseStake}
          options={STAKE_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
        />
        {stakeCategory === "money" ? (
          <Input
            label="Multa de práctica"
            name="fine"
            prefix="$"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1.000"
            value={fine ? new Intl.NumberFormat("es-CL").format(Number(fine)) : ""}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
              setFine(Number(digits) > MAX_FINE ? fine : digits);
            }}
            helper={fields.fineAmount > 0 ? `Si no llegas, anotas ${formatCLP(fields.fineAmount)}. No entra en Deudas.` : undefined}
          />
        ) : null}
        {written ? (
          <Input
            label={stakeCategory === "other" ? "Consecuencia" : (STAKE_CATEGORIES.find((c) => c.value === stakeCategory)?.label ?? "Consecuencia")}
            name="stake"
            autoComplete="off"
            maxLength={80}
            placeholder={preset ?? "Escribe la consecuencia"}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 80))}
            helper={
              preset
                ? "Puedes cambiarlo. Se anota en la práctica y no entra en Deudas."
                : "Se anota en la práctica. No entra en Deudas."
            }
          />
        ) : null}
        {stakeCategory === "none" ? (
          <p className="text-small text-muted">Si no llegas, queda anotado. No entra en Deudas.</p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-small text-ink">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || !ready}>
        {pending ? "Creando…" : "Empezar la práctica"}
      </Button>
    </form>
  );
}

export function ClosePractice({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("¿Eliminar esta práctica? No se puede deshacer.")) return;
          start(async () => {
            const r = await cancelPractice(id);
            if (!r.ok) setError(r.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Eliminando…" : "Eliminar"}
      </Button>
      {error ? (
        <p role="alert" className="text-small text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
