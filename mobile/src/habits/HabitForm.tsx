import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { CHIP_LABEL, DEFAULT_DAYS, DEFAULT_QUANTITY, FREQUENCY, LOG_TYPE_OPTIONS, PHOTO_DROPS_LOG, STEPS_HELP, habitFormError, logTypeHint, logTypeOff, pickPreset } from "@/components/habit-form-logic";
import type { LogType } from "@/domain/logs";
import { MAX_ITEMS, MAX_ITEM_LABEL, MAX_NAME, PRESETS, PRESET_KEYS, photoTogglePatch, type HabitDraft, type PresetKey } from "@/domain/presets";
import type { GoalIssue } from "@/lib/quantity-queue";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, Chip, ChipRow, FieldNote, IconButton, Input, Segmented, Toggle, Txt } from "../ui";
import { ColorPicker } from "./ColorPicker";
import { HabitIcon } from "./HabitIcon";
import { IconPicker } from "./IconPicker";
import { ReminderTimeField, StartDateField } from "./pickers";
import { QuantityFields } from "./QuantityFields";
import { useReturnTo } from "./use-return-to";
import { VisibilityPicker } from "./VisibilityPicker";
import { WeekdayPicker } from "./WeekdayPicker";

type Props = {
  initial: HabitDraft;
  habitId?: string;
  /** the owner's local today (yyyy-MM-dd), for the start day */
  today: string;
  /** editing a habit still waiting for its start day */
  scheduled?: boolean;
  /** the habit is in a proposed or active challenge: fixed unit, the goal cannot go down */
  quantityLockedReason?: string | null;
};

/** Create (with preset chips) or edit a habit. */
export function HabitForm({ initial, habitId, quantityLockedReason = null, today, scheduled = false }: Props) {
  const returnTo = useReturnTo();
  const save = useAction();
  const [draft, setDraft] = useState<HabitDraft>(initial);
  const [chosen, setChosen] = useState<PresetKey | "other">("other");
  // why the quantity goal cannot be saved, told by its fields (draft.target is NaN for both causes)
  const goalIssue = useRef<GoalIssue>(null);
  const editing = habitId !== undefined;
  const { frequency } = draft;
  const kind = frequency.type === "weekly" ? "weekly" : frequency.weekdays ? "days" : "daily";
  const times = frequency.type === "weekly" ? frequency.target : 3;
  const days = frequency.type === "daily" && frequency.weekdays ? frequency.weekdays : DEFAULT_DAYS;
  // a locked quantity habit keeps its type (the database refuses leaving it)
  const lockedType = quantityLockedReason !== null && initial.logType === "quantity";

  const patch = (p: Partial<HabitDraft>) => setDraft((d) => ({ ...d, ...p }));
  function pick(key: PresetKey | "other") {
    setChosen(key);
    goalIssue.current = null;
    setDraft((d) => pickPreset(d, key));
    save.setError(null);
  }
  function pickLogType(logType: LogType) {
    patch({ logType, quantity: logType === "quantity" ? (draft.quantity ?? DEFAULT_QUANTITY) : draft.quantity });
  }
  function submit() {
    const problem = habitFormError(draft, { quantityLockedReason, goalIssue: goalIssue.current, canSchedule: !editing || scheduled, today });
    if (problem) return save.setError(problem);
    void save.run(async () => (editing ? actions.habitos.updateHabit(habitId, draft) : actions.habitos.createHabit(draft)), {
      // a habit still waiting has no page of its own yet: back to Hoy, where it is listed
      success: () => returnTo(editing && !(scheduled && draft.startsOn) ? `/habitos/${habitId}` : "/"),
    });
  }

  return (
    <View style={{ gap: 20 }}>
      {editing ? null : (
        <ChipRow>
          {PRESET_KEYS.map((key) => (
            <Chip key={key} label={CHIP_LABEL[key] ?? PRESETS[key].name} selected={chosen === key} icon={<HabitIcon name={PRESETS[key].icon} size={16} />} onPress={() => pick(key)} />
          ))}
          <Chip label="Otro" icon="plus" selected={chosen === "other"} onPress={() => pick("other")} />
        </ChipRow>
      )}
      <Input label="Nombre" value={draft.name} maxLength={MAX_NAME} placeholder="Practicar guitarra" onChangeText={(name) => patch({ name })} />
      <View style={{ gap: 8 }}>
        <Txt v="small">Ícono</Txt>
        <IconPicker value={draft.icon} onChange={(icon) => patch({ icon })} />
      </View>
      <ColorPicker value={draft.color} onChange={(color) => patch({ color })} />

      <View style={{ gap: 8 }}>
        <Txt v="small">Frecuencia</Txt>
        <Segmented
          label="Frecuencia"
          options={FREQUENCY}
          value={kind}
          onChange={(k) => patch({ frequency: k === "daily" ? { type: "daily" } : k === "days" ? { type: "daily", weekdays: days } : { type: "weekly", target: times } })}
        />
        {kind === "days" ? <WeekdayPicker value={days} onChange={(weekdays) => patch({ frequency: { type: "daily", weekdays } })} /> : null}
        {kind === "weekly" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Txt style={{ flex: 1 }}>Veces por semana</Txt>
            <IconButton icon="minus" label="Una vez menos" disabled={times <= 1} onPress={() => patch({ frequency: { type: "weekly", target: times - 1 } })} />
            <Txt v="mono" accessibilityLiveRegion="polite">{times}</Txt>
            <IconButton icon="plus" label="Una vez más" disabled={times >= 7} onPress={() => patch({ frequency: { type: "weekly", target: times + 1 } })} />
          </View>
        ) : null}
      </View>

      {draft.items.length > 0 ? (
        <ToggleRow
          label="Foto en cada paso"
          hint={draft.visibility === "private" ? "Opcional." : "Opcional. Tus amigos verán las fotos."}
          checked={draft.items.every((i) => i.requiresPhoto)}
          onChange={(on) => patch({ items: draft.items.map((i) => ({ ...i, requiresPhoto: on })) })}
        />
      ) : (
        <ToggleRow label="Requiere foto" hint="Pide una foto en vivo al marcarlo." checked={draft.requiresPhoto} onChange={(on) => patch(photoTogglePatch(draft, on, editing))} />
      )}
      {editing && draft.requiresPhoto && draft.logType === "none" && (initial.logType === "time" || initial.logType === "quantity") ? <Txt v="small" color="muted">{PHOTO_DROPS_LOG}</Txt> : null}

      <StepsField items={draft.items} onChange={patch} />

      <View style={{ gap: 8 }}>
        <Txt v="small">Registro detallado</Txt>
        <LogTypePicker value={draft.logType} off={(t) => logTypeOff(draft, t, lockedType)} onChange={pickLogType} />
        <Txt v="small" color="muted">{logTypeHint(draft)}</Txt>
        {draft.logType === "quantity" ? (
          <QuantityFields
            key={chosen} // another preset brings another goal: its fields start again
            value={draft.quantity ?? DEFAULT_QUANTITY}
            onChange={(quantity) => patch({ quantity })}
            lockedReason={quantityLockedReason}
            onGoalIssue={(issue) => { goalIssue.current = issue; }}
          />
        ) : null}
      </View>

      <ReminderTimeField value={draft.reminderTime ?? null} onChange={(reminderTime) => patch({ reminderTime })} />
      {!editing || scheduled ? <StartDateField value={draft.startsOn ?? null} today={today} onChange={(startsOn) => patch({ startsOn })} /> : null}
      <VisibilityPicker value={draft.visibility} onChange={(visibility) => patch({ visibility })} />
      <FieldNote error={save.error} />
      <Button label={editing ? "Guardar cambios" : draft.startsOn ? "Programar hábito" : "Crear hábito"} pending={save.pending} onPress={submit} />
    </View>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Txt v="bodyMedium">{label}</Txt>
        <Txt v="small" color="muted">{hint}</Txt>
      </View>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </View>
  );
}

/** The parts of the day of a habit ("Desayuno", "Almuerzo"): written, removed and added here. */
function StepsField({ items, onChange }: { items: HabitDraft["items"]; onChange: (p: Partial<HabitDraft>) => void }) {
  const { colors } = useTheme();
  const [help, setHelp] = useState(false);
  const full = items.length >= MAX_ITEMS;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Txt v="small">Pasos del día (opcional)</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Qué son los pasos del día" accessibilityState={{ expanded: help }} onPress={() => setHelp((v) => !v)} hitSlop={8} style={{ width: 32, height: 28, alignItems: "center", justifyContent: "center" }}>
          <PhosphorIcon name="info" size={18} weight="regular" color={colors.muted} />
        </Pressable>
        <Txt v="small" color="muted" style={{ flex: 1, textAlign: "right" }}>{items.length}</Txt>
      </View>
      {help ? <Txt v="small" color="muted">{STEPS_HELP}</Txt> : null}
      <Card style={{ paddingLeft: 16, paddingRight: 4 }}>
        {items.map((item, i) => (
          <View key={i} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <TextInput
              accessibilityLabel={`Paso ${i + 1}`}
              // a step just added opens the keyboard on it
              autoFocus={item.label === ""}
              value={item.label}
              maxLength={MAX_ITEM_LABEL}
              onChangeText={(label) => onChange({ items: items.map((it, n) => (n === i ? { ...it, label } : it)) })}
              selectionColor={colors.accent}
              cursorColor={colors.accent}
              style={{ flex: 1, minHeight: 44, padding: 0, fontSize: 15, fontFamily: FONT.regular, color: colors.ink }}
            />
            <IconButton icon="x" size={16} label={`Quitar ${item.label || `paso ${i + 1}`}`} onPress={() => onChange({ items: items.filter((_, n) => n !== i), requiresPhoto: false })} />
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar paso"
          accessibilityState={{ disabled: full }}
          disabled={full}
          // a habit with steps does not carry a detailed log
          onPress={() => onChange({ items: [...items, { label: "", requiresPhoto: false }], requiresPhoto: false, logType: "none" })}
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, opacity: full ? 0.4 : 1 }}
        >
          <PhosphorIcon name="plus" size={16} color={colors.accent} />
          <Txt color="accent">Agregar paso</Txt>
        </Pressable>
      </Card>
    </View>
  );
}

/** The look of `Segmented`, but wrapping: seven long labels do not fit one row. */
function LogTypePicker({ value, off, onChange }: { value: LogType; off: (t: LogType) => boolean; onChange: (t: LogType) => void }) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Registro detallado" style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.field }}>
      {LOG_TYPE_OPTIONS.map((o) => {
        const on = o.value === value;
        const disabled = off(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={{ height: 44, flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: on ? colors.raised : "transparent", elevation: on ? 1 : 0, opacity: disabled ? 0.4 : 1 }}
          >
            <Txt v="smallMedium" color={on ? "ink" : "muted"} style={{ fontSize: 14 }}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
