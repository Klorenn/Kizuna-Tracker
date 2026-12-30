import { useState, type ComponentProps } from "react";
import { Pressable, View } from "react-native";
import { startBounds, startLabel, startsOnError } from "@/domain/habit-start";
import { shortDate } from "@/lib/goals-data";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, PickerField, Sheet, Txt } from "../ui";

/** A date or time that may be empty: the system picker plus a button that clears it. */
export function OptionalPicker({ value, onChange, clearLabel, ...field }: Omit<ComponentProps<typeof PickerField>, "onChange"> & { onChange: (v: string | null) => void; clearLabel: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      <View style={{ flex: 1 }}>
        <PickerField format={field.mode === "date" ? shortDate : undefined} {...field} value={value} onChange={onChange} />
      </View>
      {value ? (
        // level with the field, under its label
        <View style={{ marginTop: 29 }}>
          <IconButton icon="x" size={18} color="muted" label={clearLabel} onPress={() => onChange(null)} />
        </View>
      ) : null}
    </View>
  );
}

/** Optional future day for the habit to start on; until then it stays out of Hoy. Empty means today. */
export function StartDateField({ value, today, onChange }: { value: string | null; today: string; onChange: (v: string | null) => void }) {
  const { min, max } = startBounds(today);
  const error = startsOnError(value, today);
  return (
    <OptionalPicker
      mode="date"
      label="Fecha de inicio (opcional)"
      clearLabel="Quitar fecha de inicio"
      min={min}
      max={max}
      value={value}
      onChange={onChange}
      error={error}
      helper={value && !error ? `${startLabel(value, today)}. Hasta ese día no aparece en Hoy ni cuenta para tu racha.` : "Sin fecha, empieza hoy."}
    />
  );
}

/** Optional time for this habit's own reminder. Empty means it stays in the daily one. */
export function ReminderTimeField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <OptionalPicker
      mode="time"
      label="Recordatorio (opcional)"
      clearLabel="Quitar recordatorio"
      value={value}
      onChange={onChange}
      helper={value ? "Te avisamos a esa hora si aún no lo marcas." : "Sin hora, entra en tu recordatorio diario."}
    />
  );
}

/** The web's `<select>`: a field that opens its options in a sheet. */
export function SelectField<T extends string>({ label, hideLabel, options, value, onChange }: { label: string; hideLabel?: boolean; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const text = options.find((o) => o.value === value)?.label ?? "Elegir";
  return (
    <View style={{ gap: 8 }}>
      {hideLabel ? null : <Txt v="small">{label}</Txt>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.outlineStrong, backgroundColor: pressed ? colors.field : colors.paper })}
      >
        <Txt numberOfLines={1} style={{ flex: 1 }}>{text}</Txt>
        <PhosphorIcon name="caret-down" size={18} color={colors.muted} />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((o) => (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: o.value === value }}
              onPress={() => {
                onChange(o.value);
                setOpen(false);
              }}
              style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <Txt style={{ flex: 1 }}>{o.label}</Txt>
              {o.value === value ? <PhosphorIcon name="check" weight="bold" color={colors.accent} /> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}
