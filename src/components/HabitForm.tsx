"use client";

import { Info, Minus, Plus, Warning, X } from "@phosphor-icons/react";
import { radioKeyTarget } from "@/lib/radio-keys";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { createHabit, updateHabit } from "@/app/(app)/habitos/actions";
import {
  MAX_ITEMS,
  PRESETS,
  PRESET_KEYS,
  customDraft,
  photoTogglePatch,
  presetDraft,
  validateHabitDraft,
  type HabitDraft,
  type PresetKey,
} from "@/domain/presets";
import { startsOnError } from "@/domain/habit-start";
import { LOG_TYPES, LOG_TYPE_LABEL, type LogType } from "@/domain/logs";
import type { QuantityConfig } from "@/domain/quantity";
import { draftExtraError } from "@/lib/habit-draft-checks";
import { assertOnline } from "@/lib/offline-copy";
import { TYPED_AMOUNT_COPY, type GoalIssue } from "@/lib/quantity-queue";
import { ColorPicker } from "./ColorPicker";
import { IconPicker } from "./IconPicker";
import { VisibilityPicker } from "./VisibilityPicker";
import { HabitIcon } from "./habit-icon";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { Input } from "./ui/Input";
import { Segmented } from "./ui/Segmented";
import { Toggle } from "./ui/Toggle";
import { QuantityFields } from "./logs/QuantityFields";
import { ReminderTimeField } from "./ReminderTimeField";
import { StartDateField } from "./StartDateField";
import { WeekdayPicker } from "./WeekdayPicker";
import type { Weekday } from "@/domain/types";

const CHIP_LABEL: Partial<Record<PresetKey, string>> = { gym: "Gym" };
const FREQUENCY = [
  { value: "daily", label: "Diaria" },
  { value: "days", label: "Días fijos" },
  { value: "weekly", label: "Por semana" },
] as const;
/** A new "días fijos" habit starts on weekdays (Monday to Friday). */
const DEFAULT_DAYS: Weekday[] = [1, 2, 3, 4, 5];
const LOG_TYPE_OPTIONS = LOG_TYPES.map((value) => ({ value, label: LOG_TYPE_LABEL[value] }));
const DEFAULT_QUANTITY: QuantityConfig = {
  unit: "ml",
  label: null,
  target: 2000,
  step: 250,
  display: "glasses",
  glassMl: 250,
};
const STEPS_NO_LOG = "Un hábito con pasos no lleva registro detallado.";
const PHOTO_NO_LOG = "Un hábito con foto no lleva tiempo ni cantidad.";
const LOG_TYPE_HINT: Record<LogType, string> = {
  none: "Solo marcas si lo hiciste.",
  reading: "Anotas el libro y las páginas de cada día.",
  workout: "Anotas el tipo de día, los ejercicios y los pesos.",
  time: "Anotas cuánto rato le dedicaste.",
  watch: "Anotas qué viste.",
  quantity: "Sumas hasta llegar a la meta diaria.",
  cardio: "Anotas distancia y tiempo.",
};

/** Create (with preset chips) or edit a habit. */
export function HabitForm({
  initial,
  habitId,
  quantityLockedReason = null,
  today,
  scheduled = false,
}: {
  initial: HabitDraft;
  habitId?: string;
  /** The owner's local today (yyyy-MM-dd), for the start day picker. */
  today: string;
  /** Editing a habit that is still waiting for its start day. */
  scheduled?: boolean;
  /** Set when the habit is in a proposed or active challenge: the unit is fixed and the goal cannot go down. */
  quantityLockedReason?: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<HabitDraft>(initial);
  const [chosen, setChosen] = useState<PresetKey | "other" | null>(
    habitId ? null : "other",
  );
  const [error, setError] = useState<string | null>(null);
  // why the quantity goal cannot be saved, reported by the fields (draft.target is NaN for both causes)
  const goalIssue = useRef<GoalIssue>(null);
  const [stepsHelp, setStepsHelp] = useState(false);
  const stepsHelpId = useId();
  const [pending, start] = useTransition();
  const editing = habitId !== undefined;
  const logHintId = useId();
  const hasItems = draft.items.length > 0;
  const weeklyTarget = draft.frequency.type === "weekly" ? draft.frequency.target : 3;
  const frequencyKind = draft.frequency.type === "weekly" ? "weekly" : draft.frequency.weekdays ? "days" : "daily";
  const days = draft.frequency.type === "daily" && draft.frequency.weekdays ? draft.frequency.weekdays : DEFAULT_DAYS;

  function patch(p: Partial<HabitDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }
  function pick(key: PresetKey | "other") {
    setChosen(key);
    // a picked reminder time survives switching presets
    setDraft((d) => ({
      ...(key === "other" ? customDraft() : presetDraft(key)),
      reminderTime: d.reminderTime ?? null,
      startsOn: d.startsOn ?? null,
    }));
    setError(null);
  }
  // a locked quantity habit keeps its type (the database refuses leaving it)
  const lockedType = quantityLockedReason !== null && initial.logType === "quantity";
  // what the database refuses: steps with any log; a photo with time or quantity
  const logTypeOff = (t: LogType) =>
    (lockedType && t !== "quantity") ||
    (t !== "none" && (hasItems || (draft.requiresPhoto && (t === "time" || t === "quantity"))));
  function pickLogType(logType: LogType) {
    if (logTypeOff(logType)) return;
    patch({ logType, quantity: logType === "quantity" ? (draft.quantity ?? DEFAULT_QUANTITY) : draft.quantity });
  }
  function setItem(index: number, label: string) {
    patch({ items: draft.items.map((it, i) => (i === index ? { ...it, label } : it)) });
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!assertOnline(setError)) return;
    // an unusable goal arrives as NaN: the lock reason only when it is a valid number below the lock;
    // an empty or non-numeric goal gets the invalid-number message
    if (quantityLockedReason && draft.logType === "quantity" && draft.quantity && !Number.isFinite(draft.quantity.target)) {
      const issue = goalIssue.current;
      return setError(issue?.kind === "below" ? quantityLockedReason : issue?.kind === "invalid" ? issue.error : TYPED_AMOUNT_COPY.invalid);
    }
    const valid = validateHabitDraft(draft);
    if (!valid.ok) return setError(valid.error);
    const extra = draftExtraError(draft);
    if (extra) return setError(extra);
    const canSchedule = !editing || scheduled;
    const startError = canSchedule ? startsOnError(draft.startsOn, today) : null;
    if (startError) return setError(startError);
    setError(null);
    start(async () => {
      const result = editing ? await updateHabit(habitId, draft) : await createHabit(draft);
      if (!result.ok) return setError(result.error);
      // a habit still waiting has no page of its own yet: back to Hoy, where it is listed
      router.push(editing && !(scheduled && draft.startsOn) ? `/habitos/${habitId}` : "/");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {!editing ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Hábitos predefinidos">
          {PRESET_KEYS.map((key) => (
            <Chip
              key={key}
              selected={chosen === key}
              icon={<HabitIcon name={PRESETS[key].icon} size={16} />}
              onClick={() => pick(key)}
            >
              {CHIP_LABEL[key] ?? PRESETS[key].name}
            </Chip>
          ))}
          <Chip
            selected={chosen === "other"}
            icon={<Plus size={16} weight="light" aria-hidden />}
            onClick={() => pick("other")}
          >
            Otro
          </Chip>
        </div>
      ) : null}

      <Input
        label="Nombre"
        name="name"
        value={draft.name}
        maxLength={60}
        placeholder="Practicar guitarra"
        onChange={(e) => patch({ name: e.target.value })}
      />

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Ícono</p>
        <IconPicker value={draft.icon} onChange={(icon) => patch({ icon })} />
      </div>

      <ColorPicker value={draft.color} onChange={(color) => patch({ color })} />

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Frecuencia</p>
        <Segmented
          label="Frecuencia"
          options={FREQUENCY}
          value={frequencyKind}
          onChange={(kind) =>
            patch({
              frequency:
                kind === "daily"
                  ? { type: "daily" }
                  : kind === "days"
                    ? { type: "daily", weekdays: days }
                    : { type: "weekly", target: weeklyTarget },
            })
          }
        />
        {frequencyKind === "days" ? (
          <WeekdayPicker value={days} onChange={(weekdays) => patch({ frequency: { type: "daily", weekdays } })} />
        ) : null}
        {draft.frequency.type === "weekly" ? (
          <div className="flex items-center gap-3">
            <p className="flex-1 text-body text-ink">Veces por semana</p>
            <button
              type="button"
              aria-label="Una vez menos"
              disabled={weeklyTarget <= 1}
              onClick={() => patch({ frequency: { type: "weekly", target: weeklyTarget - 1 } })}
              className="flex size-11 items-center justify-center rounded-full border border-outline-strong bg-surface disabled:opacity-40"
            >
              <Minus size={20} weight="light" aria-hidden />
            </button>
            <span className="font-mono text-body font-medium text-ink" aria-live="polite">
              {weeklyTarget}
            </span>
            <button
              type="button"
              aria-label="Una vez más"
              disabled={weeklyTarget >= 7}
              onClick={() => patch({ frequency: { type: "weekly", target: weeklyTarget + 1 } })}
              className="flex size-11 items-center justify-center rounded-full border border-outline-strong bg-surface disabled:opacity-40"
            >
              <Plus size={20} weight="light" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      {hasItems ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-ink">Foto en cada paso</p>
            <p className="text-small text-muted">
              {draft.visibility === "private"
                ? "Opcional."
                : "Opcional. Tus amigos verán las fotos."}
            </p>
          </div>
          <Toggle
            label="Foto en cada paso"
            checked={draft.items.every((i) => i.requiresPhoto)}
            onChange={(on) =>
              patch({ items: draft.items.map((i) => ({ ...i, requiresPhoto: on })) })
            }
          />
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-ink">Requiere foto</p>
            <p className="text-small text-muted">Pide una foto en vivo al marcarlo.</p>
          </div>
          <Toggle
            label="Requiere foto"
            checked={draft.requiresPhoto}
            onChange={(on) => patch(photoTogglePatch(draft, on, editing))}
          />
        </div>
      )}
      {editing && draft.requiresPhoto && draft.logType === "none" && (initial.logType === "time" || initial.logType === "quantity") ? (
        <p className="text-small text-pretty text-muted">
          Al pedir foto se quita el registro de tiempo o de cantidad. El día se marca con la foto.
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-small">
          <p className="flex-1 text-ink">
            Pasos del día (opcional){" "}
            <button
              type="button"
              aria-label="Qué son los pasos del día"
              aria-expanded={stepsHelp}
              aria-controls={stepsHelpId}
              onClick={() => setStepsHelp((v) => !v)}
              className="-my-2 inline-flex size-8 items-center justify-center align-middle text-muted"
            >
              <Info size={18} weight="regular" aria-hidden />
            </button>
          </p>
          <p className="text-muted">{draft.items.length}</p>
        </div>
        {stepsHelp ? (
          <p id={stepsHelpId} className="text-small text-pretty text-muted">
            Son las partes en las que divides tu día para este hábito: por ejemplo, en &quot;Comer bien&quot;: Desayuno, Almuerzo, Once y Cena. Cada día marcas los pasos que hiciste, y el hábito cuenta como
            cumplido cuando están todos los que dejaste escritos. Si tu hábito es una sola acción (leer, salir
            a caminar), déjalo vacío.
          </p>
        ) : null}
        <div className="flex flex-col rounded-lg border border-line bg-surface px-4">
          {draft.items.map((item, index) => (
            <div key={index} className="flex min-h-12 items-center gap-3 border-b border-line">
              <input
                aria-label={`Paso ${index + 1}`}
                value={item.label}
                maxLength={40}
                onChange={(e) => setItem(index, e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
              />
              <button
                type="button"
                aria-label={`Quitar ${item.label || `paso ${index + 1}`}`}
                onClick={() =>
                  patch({
                    items: draft.items.filter((_, i) => i !== index),
                    requiresPhoto: false,
                  })
                }
                className="flex size-11 -mr-3 items-center justify-center text-ink"
              >
                <X size={16} weight="light" aria-hidden />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={draft.items.length >= MAX_ITEMS}
            onClick={() =>
              patch({
                items: [...draft.items, { label: "", requiresPhoto: false }],
                requiresPhoto: false,
                // a habit with steps does not carry a detailed log
                logType: "none",
              })
            }
            className="flex min-h-12 items-center gap-2 text-body text-accent disabled:opacity-40"
          >
            <Plus size={16} weight="light" aria-hidden />
            Agregar paso
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Registro detallado</p>
        {/* Segmented look, but wrapping: seven options with long labels do not fit one row at 375 px */}
        <div
          role="radiogroup"
          aria-label="Registro detallado"
          aria-describedby={logHintId}
          className="flex flex-wrap gap-1 rounded-md bg-field p-1"
          onKeyDown={(e) => {
            const enabled = LOG_TYPE_OPTIONS.filter((o) => !logTypeOff(o.value));
            const at = enabled.findIndex((o) => o.value === draft.logType);
            const to = radioKeyTarget(e.key, Math.max(at, 0), enabled.length);
            if (to === null) return;
            e.preventDefault();
            pickLogType(enabled[to].value);
            const index = LOG_TYPE_OPTIONS.findIndex((o) => o.value === enabled[to].value);
            e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus();
          }}
        >
          {LOG_TYPE_OPTIONS.map((o) => {
            const selected = o.value === draft.logType;
            const off = logTypeOff(o.value);
            // roving tabindex over the enabled options: the selected one, else the first enabled
            const firstEnabled = LOG_TYPE_OPTIONS.find((x) => !logTypeOff(x.value));
            const anySelected = LOG_TYPE_OPTIONS.some((x) => x.value === draft.logType && !logTypeOff(x.value));
            const tab = !off && (selected || (!anySelected && o === firstEnabled));
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={off}
                tabIndex={tab ? 0 : -1}
                onClick={() => pickLogType(o.value)}
                className={`h-11 flex-auto rounded-md px-3 text-[14px] font-medium whitespace-nowrap transition-colors duration-[120ms] disabled:opacity-40 ${
                  selected ? "bg-raised text-ink shadow-card" : "text-muted"
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        <p id={logHintId} className="text-small text-muted">
          {hasItems ? STEPS_NO_LOG : draft.requiresPhoto ? `${PHOTO_NO_LOG} ${LOG_TYPE_HINT[draft.logType]}` : LOG_TYPE_HINT[draft.logType]}
        </p>
        {draft.logType === "quantity" ? (
          <QuantityFields
            value={draft.quantity ?? DEFAULT_QUANTITY}
            onChange={(quantity) => patch({ quantity })}
            lockedReason={quantityLockedReason}
            onGoalIssue={(issue) => {
              goalIssue.current = issue;
            }}
          />
        ) : null}
      </div>

      <ReminderTimeField value={draft.reminderTime ?? null} onChange={(reminderTime) => patch({ reminderTime })} />

      {!editing || scheduled ? (
        <StartDateField value={draft.startsOn ?? null} today={today} onChange={(startsOn) => patch({ startsOn })} />
      ) : null}

      <VisibilityPicker value={draft.visibility} onChange={(visibility) => patch({ visibility })} />

      {error ? (
        <p role="alert" className="flex items-center gap-1 text-small text-ink">
          <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {editing ? "Guardar cambios" : draft.startsOn ? "Programar hábito" : "Crear hábito"}
      </Button>
    </form>
  );
}
