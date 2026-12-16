"use client";

import { ArrowRight, Lock, Minus, Plus, Receipt, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addChallengeItem, proposeChallenge } from "@/app/(app)/retos/actions";
import { formatCLP } from "@/domain/ledger";
import type { IconKey } from "@/domain/presets";
import {
  MAX_FINE,
  STAKE_CATEGORIES,
  STAKE_NOTE_PRESET,
  stakeFromCategory,
  termsSummary,
  validateAddItemInput,
  validateChallengeInput,
  type OpenTerms,
  type StakeCategory,
} from "@/lib/challenge-form";
import { assertOnline } from "@/lib/offline-copy";
import { ExistingChallengeNotice } from "./ExistingChallengeNotice";
import { HabitIcon } from "./habit-icon";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Segmented } from "./ui/Segmented";

export type FriendOption = { id: string; name: string; username: string };
export type HabitOption = { id: string; name: string; icon: string; requiresPhoto: boolean };

const SELECT =
  "h-11 w-full rounded-md border border-outline-strong bg-paper px-3 text-body text-ink outline-none focus:border-accent focus:shadow-[inset_0_0_0_1px_var(--color-accent)]";

const WRITTEN: readonly StakeCategory[] = ["exercise", "food", "favor", "other"];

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

function PersonRows({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; name: string; username: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-small text-ink">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
        {options.map((o) => {
          const selected = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.id)}
              className={`flex min-h-12 items-center gap-3 rounded-md border px-3 py-2 text-left ${
                selected ? "border-accent bg-accent-soft" : "border-transparent bg-field"
              }`}
            >
              <span className="min-w-0 flex-1 truncate text-body text-ink">{o.name}</span>
              {o.username ? <span className="shrink-0 text-small text-muted">@{o.username}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ChallengeForm({
  friends,
  habits,
  initialHabitId,
  habitLocked,
  initialRivalId = null,
  openTerms = {},
  initialMode = "new",
  initialChallengeId = null,
}: {
  friends: FriendOption[];
  habits: HabitOption[];
  initialHabitId: string | null;
  habitLocked: boolean;
  /** From a friend's profile ("Retar"): preselected on Nuevo reto, still changeable. Never forces Sub-reto. */
  initialRivalId?: string | null;
  /** Terms of each open challenge, keyed by the other person. */
  openTerms?: Record<string, OpenTerms>;
  /** `?reto=` opens Sub-reto. Anything else starts on Nuevo reto. */
  initialMode?: "new" | "sub";
  initialChallengeId?: string | null;
}) {
  const startRival = initialRivalId && friends.some((f) => f.id === initialRivalId) ? initialRivalId : "";
  const [createMode, setCreateMode] = useState<"new" | "sub">(initialMode);
  const [rivalId, setRivalId] = useState(startRival);
  const [subId, setSubId] = useState(initialChallengeId ?? "");
  const [habitId, setHabitId] = useState(initialHabitId ?? "");
  const [type, setType] = useState<"daily" | "weekly">("weekly");
  const opened = Object.values(openTerms).find((t) => t.id === initialChallengeId);
  const [target, setTarget] = useState(4);
  const [subTarget, setSubTarget] = useState(opened?.frequency.type === "weekly" ? opened.frequency.target : 4);
  const [weeks, setWeeks] = useState(4);
  const [stakeCategory, setStakeCategory] = useState<StakeCategory>("money");
  const [fine, setFine] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  // the server refused a second open challenge: stay on Nuevo reto and show the notice
  const [found, setFound] = useState<Record<string, string | null>>({});
  const [busy, start] = useTransition();
  const router = useRouter();

  const subOptions = Object.entries(openTerms).map(([id, terms]) => {
    const friend = friends.find((f) => f.id === id);
    return {
      id: terms.id,
      name: terms.title ?? friend?.name ?? "Tu amigo",
      username: friend?.username ?? "",
      friendName: friend?.name ?? "",
      terms,
    };
  });
  const selectedSub = subOptions.find((o) => o.id === subId) ?? null;
  const adding = createMode === "sub" && selectedSub?.terms.canAdd === true;

  const rival = friends.find((f) => f.id === rivalId);
  // known up front from openTerms; a server "exists" answer (found) covers a race the page did not know about
  const knownId = rivalId ? (openTerms[rivalId]?.id ?? null) : null;
  const existing =
    createMode !== "new" || !rivalId ? undefined : rivalId in found ? found[rivalId] : knownId !== null ? knownId : undefined;
  const hasExisting = existing !== undefined;
  const blockedHabits = new Set(createMode === "sub" ? (selectedSub?.terms.takenHabitIds ?? []) : []);
  const habitChoices = habits.filter((h) => !blockedHabits.has(h.id));
  const chosenHabitId = blockedHabits.has(habitId) ? "" : habitId;
  const habit = habits.find((h) => h.id === chosenHabitId);
  const typedFine = stakeCategory === "money" && fine ? Number(fine) : 0;
  const fields = stakeFromCategory(stakeCategory, typedFine, note);
  const frequency = type === "daily" ? ({ type: "daily" } as const) : ({ type: "weekly", target } as const);
  const valid = validateChallengeInput({
    rivalId,
    habitId,
    frequency,
    weeks,
    fineAmount: fields.fineAmount,
    stakeNote: fields.stakeNote,
    stake: fields.stake,
  }).ok;
  const fineShown = fields.fineAmount > 0 ? formatCLP(fields.fineAmount) : "la multa";
  const consequence = note.trim() || "la consecuencia";
  const who = rival?.name.split(" ")[0] ?? "tu amigo";
  const subName = selectedSub?.friendName ? selectedSub.friendName.split(" ")[0] : null;
  const habitWho = createMode === "sub" ? (subName ?? "tu amigo") : who;
  const written = WRITTEN.includes(stakeCategory);
  const preset = STAKE_NOTE_PRESET[stakeCategory];

  const addTarget = selectedSub?.terms.frequency.type === "weekly" ? subTarget : null;
  const addValid =
    adding &&
    selectedSub !== null &&
    validateAddItemInput(
      { challengeId: selectedSub.terms.id, habitId: chosenHabitId, target: addTarget },
      selectedSub.terms.frequency.type === "weekly" ? "weekly" : "daily",
    ).ok;

  function chooseStake(next: StakeCategory) {
    if (next === stakeCategory) return;
    setStakeCategory(next);
    const starter = STAKE_NOTE_PRESET[next];
    if (starter) setNote(starter);
    else if (next === "other") setNote("");
  }

  function pickChallenge(id: string) {
    setSubId(id);
    const choice = subOptions.find((o) => o.id === id);
    if (choice?.terms.frequency.type === "weekly") setSubTarget(choice.terms.frequency.target);
    if (choice?.terms.takenHabitIds?.includes(habitId)) setHabitId("");
  }

  function submit() {
    if (!assertOnline(setError)) return;
    start(async () => {
      setError(null);
      if (createMode === "sub") {
        if (!adding || !selectedSub) return;
        const r = await addChallengeItem({ challengeId: selectedSub.terms.id, habitId, target: addTarget });
        if (r.ok) router.replace(`/retos/${selectedSub.terms.id}`);
        else setError(r.error);
        return;
      }
      const r = await proposeChallenge({
        rivalId,
        habitId,
        frequency,
        weeks,
        fineAmount: fields.fineAmount,
        stakeNote: fields.stakeNote,
        stake: fields.stake,
      });
      if (r.ok) router.replace("/retos");
      else if (r.code === "exists") setFound((f) => ({ ...f, [rivalId]: r.existingId ?? null }));
      else setError(r.error);
    });
  }

  const ready = createMode === "sub" ? addValid : valid && !hasExisting;

  const habitField = (
    <>
      {habitLocked && habit ? (
        <div className="flex flex-col gap-2">
          <p className="text-small text-ink">Hábito</p>
          <div className="flex h-12 items-center gap-2 rounded-md bg-field px-3">
            <HabitIcon name={habit.icon as IconKey} />
            <p className="flex-1 truncate text-body text-ink">
              {habit.name}
              {habit.requiresPhoto ? " · foto en vivo" : ""}
            </p>
            <Lock size={16} weight="light" className="shrink-0 text-muted" aria-label="Bloqueado" />
          </div>
          <p className="text-small text-muted">
            {adding ? "Viene de tu hábito." : "Viene de tu hábito. Tu amigo elige el suyo al aceptar."}
          </p>
        </div>
      ) : null}

      {!habitLocked && habitChoices.length === 0 ? (
        <p className="text-body text-ink">Tus hábitos visibles ya están en este reto.</p>
      ) : null}
      {!habitLocked && habitChoices.length > 0 ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="habit" className="text-small text-ink">
            Tu hábito
          </label>
          <select id="habit" className={SELECT} value={chosenHabitId} onChange={(e) => setHabitId(e.target.value)}>
            <option value="">Elige un hábito</option>
            {habitChoices.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
                {h.requiresPhoto ? " · foto en vivo" : ""}
              </option>
            ))}
          </select>
          <p className="text-small text-muted">
            {habit?.requiresPhoto
              ? "Tu amigo debe elegir un hábito con foto en vivo."
              : adding && selectedSub?.terms.status === "active"
                ? `${habitWho === "tu amigo" ? "Tu amigo" : habitWho} elige el suyo si acepta.`
                : `${habitWho === "tu amigo" ? "Tu amigo" : habitWho} elige el suyo al aceptar.`}
          </p>
        </div>
      ) : null}
    </>
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) submit();
      }}
    >
      <Segmented
        label="Tipo de reto"
        value={createMode}
        onChange={setCreateMode}
        options={[
          { value: "new", label: "Nuevo reto" },
          { value: "sub", label: "Sub-reto" },
        ]}
      />

      {createMode === "new" ? (
        <>
          <PersonRows label="Amigo" value={rivalId} options={friends} onChange={setRivalId} />
          {!rivalId ? <p className="text-small text-muted">Elige a un amigo.</p> : null}
          {hasExisting ? (
            <ExistingChallengeNotice
              username={rival?.username ?? null}
              challengeId={existing}
              canAdd={Boolean(rivalId && openTerms[rivalId]?.id === existing && openTerms[rivalId]?.canAdd)}
            />
          ) : null}

          {!hasExisting ? (
            <>
          {habitField}

          <div className="flex flex-col gap-2">
            <p className="text-small text-ink">Frecuencia</p>
            <Segmented
              label="Frecuencia"
              value={type}
              onChange={setType}
              options={[
                { value: "daily", label: "Diario" },
                { value: "weekly", label: "Semanal" },
              ]}
            />
            {type === "weekly" ? (
              <Stepper label="Veces por semana" value={target} min={1} max={7} onChange={setTarget} />
            ) : null}
            <Stepper label="Duración en semanas" value={weeks} min={1} max={52} onChange={setWeeks} />
          </div>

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
                label="Multa por falla (CLP)"
                name="fine"
                prefix="$"
                inputMode="numeric"
                autoComplete="off"
                placeholder="2.500"
                value={fine ? new Intl.NumberFormat("es-CL").format(Number(fine)) : ""}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
                  setFine(Number(digits) > MAX_FINE ? fine : digits);
                }}
                helper={fields.fineAmount > 0 ? `Si no cumples, le debes ${fineShown} a ${who}.` : undefined}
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
                    ? "Puedes cambiarlo. Se anota en el reto y no entra en Deudas."
                    : "Se anota en el reto. No entra en Deudas."
                }
              />
            ) : null}
          </div>

          <div className="flex items-start gap-3 rounded-md bg-field px-4 py-3">
            <Receipt size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
            <p className="flex-1 text-small text-ink">
              {stakeCategory === "none"
                ? type === "weekly"
                  ? `Cada semana que alguien no llegue a ${target}, queda anotado, pero nadie debe plata.`
                  : "Cada día que alguien no cumpla, queda anotado, pero nadie debe plata."
                : written
                  ? type === "weekly"
                    ? `Cada semana que alguien no llegue a ${target}, la consecuencia es: ${consequence}.`
                    : `Cada día que alguien no cumpla, la consecuencia es: ${consequence}.`
                  : type === "weekly"
                    ? `Cada semana que alguien no llegue a ${target}, le debe ${fineShown} al otro. Si fallan los dos, se compensa.`
                    : `Cada día que alguien no cumpla, le debe ${fineShown} al otro. Si fallan los dos, se compensa.`}{" "}
              La app solo lo anota; no cobra ni paga.
            </p>
          </div>
            </>
          ) : null}
        </>
      ) : (
        <>
          {subOptions.length === 0 ? (
            <p className="text-body text-ink">Aún no tienes un reto abierto. Un sub-reto se suma a un reto que ya existe.</p>
          ) : (
            <PersonRows label="Reto" value={subId} options={subOptions} onChange={pickChallenge} />
          )}
          {selectedSub && adding ? (
            <>
              {habitField}
              <div className="flex flex-col gap-2">
                <p className="text-small text-ink">Condiciones del reto</p>
                <ul className="flex flex-col gap-1 rounded-md bg-field px-4 py-3 text-body text-ink">
                  {termsSummary(selectedSub.terms).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="text-small text-muted">
                  El sub-reto usa las mismas semanas y {selectedSub.terms.fineAmount > 0 ? "la misma multa" : "la misma consecuencia"}. Si fallas cualquiera, cuenta como una sola falla del período.
                </p>
              </div>
              {selectedSub.terms.frequency.type === "weekly" ? (
                <Stepper label="Veces por semana" value={subTarget} min={1} max={7} onChange={setSubTarget} />
              ) : null}
            </>
          ) : null}
          {createMode === "sub" && selectedSub && !selectedSub.terms.canAdd ? (
            <div className="flex flex-col gap-2">
              <ul className="flex flex-col gap-1 rounded-md bg-field px-4 py-3 text-body text-ink">
                {termsSummary(selectedSub.terms).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="text-small text-ink">
                Mientras el reto no esté aceptado, solo quien lo creó puede agregar sub-retos.
              </p>
            </div>
          ) : null}
          {!selectedSub && subOptions.length > 0 ? (
            <p className="text-small text-muted">Elige un reto para ver el hábito y las condiciones.</p>
          ) : null}
        </>
      )}

      {error ? (
        <p role="alert" className="flex items-start gap-[6px] text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={!ready || busy}>
        {ready ? <ArrowRight size={20} weight="light" aria-hidden /> : null}
        {createMode === "sub" ? "Agregar sub-reto" : valid ? `Enviar reto a ${who}` : "Enviar reto"}
      </Button>
    </form>
  );
}
