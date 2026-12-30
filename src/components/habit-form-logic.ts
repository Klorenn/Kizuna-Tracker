import { startsOnError } from "@/domain/habit-start";
import { LOG_TYPES, LOG_TYPE_LABEL, type LogType } from "@/domain/logs";
import { customDraft, presetDraft, validateHabitDraft, type HabitDraft, type PresetKey } from "@/domain/presets";
import type { QuantityConfig } from "@/domain/quantity";
import type { Weekday } from "@/domain/types";
import { draftExtraError } from "@/lib/habit-draft-checks";
import { TYPED_AMOUNT_COPY, type GoalIssue } from "@/lib/quantity-queue";

/** Rules and copy of the habit form, shared by the web form and the app's. */
export const CHIP_LABEL: Partial<Record<PresetKey, string>> = { gym: "Gym" };
export const FREQUENCY = [
  { value: "daily", label: "Diaria" },
  { value: "days", label: "Días fijos" },
  { value: "weekly", label: "Por semana" },
] as const;
/** A new "días fijos" habit starts on weekdays (Monday to Friday). */
export const DEFAULT_DAYS: Weekday[] = [1, 2, 3, 4, 5];
export const LOG_TYPE_OPTIONS = LOG_TYPES.map((value) => ({ value, label: LOG_TYPE_LABEL[value] }));
export const DEFAULT_QUANTITY: QuantityConfig = {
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
export const STEPS_HELP =
  'Son las partes en las que divides tu día para este hábito: por ejemplo, en "Comer bien": Desayuno, Almuerzo, Once y Cena. Cada día marcas los pasos que hiciste, y el hábito cuenta como cumplido cuando están todos los que dejaste escritos. Si tu hábito es una sola acción (leer, salir a caminar), déjalo vacío.';
export const PHOTO_DROPS_LOG =
  "Al pedir foto se quita el registro de tiempo o de cantidad. El día se marca con la foto.";
export const QUANTITY_LOCKED =
  "Este hábito está en un reto: puedes subir la meta, no bajarla ni cambiar la unidad.";

export const logTypeHint = (d: HabitDraft): string =>
  d.items.length > 0 ? STEPS_NO_LOG : d.requiresPhoto ? `${PHOTO_NO_LOG} ${LOG_TYPE_HINT[d.logType]}` : LOG_TYPE_HINT[d.logType];

/** The draft of a tapped preset; a picked reminder time and start day survive switching presets. */
export function pickPreset(d: HabitDraft, key: PresetKey | "other"): HabitDraft {
  return {
    ...(key === "other" ? customDraft() : presetDraft(key)),
    reminderTime: d.reminderTime ?? null,
    startsOn: d.startsOn ?? null,
  };
}

/**
 * What the database refuses: steps with any log; a photo with time or quantity; and a locked quantity habit
 * (`lockedType`) leaving its type.
 */
export function logTypeOff(d: HabitDraft, t: LogType, lockedType: boolean): boolean {
  return (
    (lockedType && t !== "quantity") ||
    (t !== "none" && (d.items.length > 0 || (d.requiresPhoto && (t === "time" || t === "quantity"))))
  );
}

/** Why the form cannot be saved, or null. `canSchedule`: a new habit, or one still waiting for its start day. */
export function habitFormError(
  draft: HabitDraft,
  o: { quantityLockedReason: string | null; goalIssue: GoalIssue; canSchedule: boolean; today: string },
): string | null {
  // an unusable goal arrives as NaN: the lock reason only when it is a valid number below the lock;
  // an empty or non-numeric goal gets the invalid-number message
  if (o.quantityLockedReason && draft.logType === "quantity" && draft.quantity && !Number.isFinite(draft.quantity.target)) {
    if (o.goalIssue?.kind === "below") return o.quantityLockedReason;
    return o.goalIssue?.kind === "invalid" ? o.goalIssue.error : TYPED_AMOUNT_COPY.invalid;
  }
  const valid = validateHabitDraft(draft);
  if (!valid.ok) return valid.error;
  return draftExtraError(draft) ?? (o.canSchedule ? startsOnError(draft.startsOn, o.today) : null);
}
