"use client";

import { ArrowRight, Lock, Minus, Plus, Receipt, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addChallengeItem, proposeChallenge } from "@/app/(app)/retos/actions";
import { formatCLP } from "@/domain/ledger";
import type { IconKey } from "@/domain/presets";
import {
  formModeFor,
  MAX_FINE,
  termsFromExisting,
  termsSummary,
  validateAddItemInput,
  validateChallengeInput,
  type OpenTerms,
  type StakeKind,
} from "@/lib/challenge-form";
import { ExistingChallengeNotice } from "./ExistingChallengeNotice";
import { HabitIcon } from "./habit-icon";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Segmented } from "./ui/Segmented";

export type FriendOption = { id: string; name: string; username: string };
export type HabitOption = { id: string; name: string; icon: string; requiresPhoto: boolean };

const SELECT =
  "h-11 w-full rounded-md border border-outline-strong bg-paper px-3 text-body text-ink outline-none focus:border-accent focus:shadow-[inset_0_0_0_1px_var(--color-accent)]";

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

export function ChallengeForm({
  friends,
  habits,
  initialHabitId,
  habitLocked,
  initialRivalId = null,
  openByRival = {},
  openTerms = {},
  addMode = null,
}: {
  friends: FriendOption[];
  habits: HabitOption[];
  initialHabitId: string | null;
  habitLocked: boolean;
  /** From a friend's profile ("Retar"): preselected, still changeable. */
  initialRivalId?: string | null;
  /** friend id -> id of the proposed/active challenge already shared with them (server-read at page load). */
  openByRival?: Record<string, string>;
  /**
   * Terms of the open challenge per friend, and the challenge this visit adds a sub-reto to
   * (`?reto=` or a preselected friend with one). With an open challenge the form adds a sub-reto to it.
   */
  openTerms?: Record<string, OpenTerms>;
  addMode?: { rivalId: string; terms: OpenTerms } | null;
}) {
  const startRival = initialRivalId ?? addMode?.rivalId ?? null;
  const [rivalId, setRivalId] = useState(startRival && friends.some((f) => f.id === startRival) ? startRival : "");
  const [habitId, setHabitId] = useState(initialHabitId ?? "");
  const [type, setType] = useState<"daily" | "weekly">("weekly");
  const [target, setTarget] = useState(addMode?.terms.frequency.type === "weekly" ? addMode.terms.frequency.target : 4);
  const [weeks, setWeeks] = useState(4);
  const [stakeKind, setStakeKind] = useState<StakeKind>("money");
  const [fine, setFine] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  // learned from the server when it refuses a duplicate that the page-load snapshot did not know about
  const [found, setFound] = useState<Record<string, string | null>>({});
  const [foundTerms, setFoundTerms] = useState<Record<string, OpenTerms>>({});
  const [busy, start] = useTransition();
  const router = useRouter();

  const rival = friends.find((f) => f.id === rivalId);
  const mode = formModeFor({ ...openTerms, ...foundTerms }, rivalId);
  const adding = mode.mode === "add";
  // an open challenge that cannot take a sub-reto (or one only the unique index knew about) just blocks
  const existing =
    mode.mode === "blocked"
      ? mode.challengeId
      : rivalId && rivalId in found && !adding
        ? found[rivalId]
        : adding
          ? undefined
          : (openByRival[rivalId] ?? undefined);
  const hasExisting = !adding && existing !== undefined;
  const habit = habits.find((h) => h.id === habitId);
  const fineAmount = stakeKind === "money" && fine ? Number(fine) : 0;
  const stakeNote = stakeKind === "custom" ? note : null;
  const frequency = type === "daily" ? ({ type: "daily" } as const) : ({ type: "weekly", target } as const);
  const valid = validateChallengeInput({ rivalId, habitId, frequency, weeks, fineAmount, stakeNote, stake: stakeKind }).ok;
  const fineShown = fineAmount > 0 ? formatCLP(fineAmount) : "la multa";
  const consequence = note.trim() || "la consecuencia";
  const who = rival?.name.split(" ")[0] ?? "tu amigo";

  const addTarget = mode.mode === "add" && mode.terms.frequency.type === "weekly" ? target : null;
  const addValid =
    mode.mode === "add" &&
    validateAddItemInput(
      { challengeId: mode.terms.id, habitId, target: addTarget },
      mode.terms.frequency.type === "weekly" ? "weekly" : "daily",
    ).ok;

  function submit() {
    start(async () => {
      setError(null);
      if (mode.mode === "add") {
        const r = await addChallengeItem({ challengeId: mode.terms.id, habitId, target: addTarget });
        if (r.ok) router.replace(`/retos/${mode.terms.id}`);
        else setError(r.error);
        return;
      }
      const r = await proposeChallenge({ rivalId, habitId, frequency, weeks, fineAmount, stakeNote, stake: stakeKind });
      if (r.ok) router.replace("/retos");
      else if (r.code === "exists") {
        setFound((f) => ({ ...f, [rivalId]: r.existingId ?? null }));
        if (r.existingId && r.terms) {
          const terms = termsFromExisting(r.existingId, r.terms);
          setFoundTerms((t) => ({ ...t, [rivalId]: terms }));
          if (terms.frequency.type === "weekly") setTarget(terms.frequency.target);
        }
      } else setError(r.error);
    });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if ((adding ? addValid : valid) && !busy && !hasExisting) submit();
      }}
    >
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

      <div className="flex flex-col gap-2">
        <label htmlFor="rival" className="text-small text-ink">
          Amigo
        </label>
        <select id="rival" className={SELECT} value={rivalId} onChange={(e) => setRivalId(e.target.value)}>
          <option value="">Elige a un amigo</option>
          {friends.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} · @{f.username}
            </option>
          ))}
        </select>
        {adding ? (
          <p className="text-small text-ink">
            Agregar sub-reto a tu reto con @{rival?.username ?? "tu amigo"}
          </p>
        ) : null}
        {hasExisting ? <ExistingChallengeNotice username={rival?.username ?? null} challengeId={existing} /> : null}
      </div>

      {!habitLocked ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="habit" className="text-small text-ink">
            Tu hábito
          </label>
          <select id="habit" className={SELECT} value={habitId} onChange={(e) => setHabitId(e.target.value)}>
            <option value="">Elige un hábito</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
                {h.requiresPhoto ? " · foto en vivo" : ""}
              </option>
            ))}
          </select>
          <p className="text-small text-muted">
            {habit?.requiresPhoto
              ? "Tu amigo debe elegir un hábito con foto en vivo."
              : adding && mode.mode === "add" && mode.terms.status === "active"
                ? `${who === "tu amigo" ? "Tu amigo" : who} elige el suyo si acepta.`
                : `${who === "tu amigo" ? "Tu amigo" : who} elige el suyo al aceptar.`}
          </p>
        </div>
      ) : null}

      {mode.mode === "add" ? (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-small text-ink">Condiciones del reto</p>
            <ul className="flex flex-col gap-1 rounded-md bg-field px-4 py-3 text-body text-ink">
              {termsSummary(mode.terms).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="text-small text-muted">
              El sub-reto usa las mismas semanas y {mode.terms.fineAmount > 0 ? "la misma multa" : "la misma consecuencia"}. Si fallas cualquiera, cuenta como una sola falla del período.
            </p>
          </div>
          {mode.terms.frequency.type === "weekly" ? (
            <Stepper label="Veces por semana" value={target} min={1} max={7} onChange={setTarget} />
          ) : null}
        </>
      ) : (
        <>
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
          value={stakeKind}
          onChange={setStakeKind}
          options={[
            { value: "money", label: "Plata" },
            { value: "none", label: "Sin multa" },
            { value: "custom", label: "Otra" },
          ]}
        />
        {stakeKind === "money" ? (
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
            helper={fineAmount > 0 ? `Si no cumples, le debes ${fineShown} a ${who}.` : undefined}
          />
        ) : null}
        {stakeKind === "custom" ? (
          <Input
            label="Consecuencia"
            name="stake"
            autoComplete="off"
            maxLength={80}
            placeholder="10 flexiones"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 80))}
            helper="Se anota en el reto. No entra en Deudas."
          />
        ) : null}
      </div>

      <div className="flex items-start gap-3 rounded-md bg-field px-4 py-3">
        <Receipt size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
        <p className="flex-1 text-small text-ink">
          {stakeKind === "none"
            ? type === "weekly"
              ? `Cada semana que alguien no llegue a ${target}, queda anotado, pero nadie debe plata.`
              : "Cada día que alguien no cumpla, queda anotado, pero nadie debe plata."
            : stakeKind === "custom"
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
      )}

      {error ? (
        <p role="alert" className="flex items-start gap-[6px] text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={!(adding ? addValid : valid) || busy || hasExisting}>
        {(adding ? addValid : valid) ? <ArrowRight size={20} weight="light" aria-hidden /> : null}
        {adding ? "Agregar sub-reto" : valid ? `Enviar reto a ${who}` : "Enviar reto"}
      </Button>
    </form>
  );
}
