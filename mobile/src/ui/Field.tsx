import DateTimePicker from "@react-native-community/datetimepicker";
import { forwardRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

/** Error (alert icon) or helper text under a field. */
export function FieldNote({ error, helper }: { error?: string | null; helper?: ReactNode }) {
  const { colors } = useTheme();
  if (error)
    return (
      <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 6 }}>
        <PhosphorIcon name="warning" size={16} color={colors.alert} />
        <Txt v="small" style={{ flex: 1 }}>{error}</Txt>
      </View>
    );
  if (!helper) return null;
  return typeof helper === "string" ? <Txt v="small" color="muted">{helper}</Txt> : <>{helper}</>;
}

export type InputProps = Omit<TextInputProps, "style"> & {
  label: string;
  /** hide the visible label (it stays as the accessible name) */
  hideLabel?: boolean;
  prefix?: string;
  suffix?: string;
  trailing?: ReactNode;
  error?: string | null;
  invalid?: boolean;
  helper?: ReactNode;
  mono?: boolean;
};

export const Input = forwardRef<ComponentRef<typeof TextInput>, InputProps>(function Input({ label, hideLabel, prefix, suffix, trailing, error, invalid, helper, mono, multiline, onFocus, onBlur, ...props }, ref) {
  const { colors, radius } = useTheme();
  const [focus, setFocus] = useState(false);
  const bad = Boolean(error) || invalid;
  return (
    <View style={{ gap: 8, alignSelf: "stretch" }}>
      {hideLabel ? null : <Txt v="small">{label}</Txt>}
      <View
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          gap: 8,
          paddingHorizontal: focus ? 11 : 12,
          borderRadius: radius.md,
          borderWidth: focus ? 2 : 1,
          borderColor: bad ? colors.alert : focus ? colors.accent : colors.outlineStrong,
          backgroundColor: colors.paper,
        }}
      >
        {prefix ? <Txt color="muted">{prefix}</Txt> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          multiline={multiline}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={{ flex: 1, minHeight: multiline ? 96 : 44, paddingVertical: multiline ? 12 : 0, paddingHorizontal: 0, fontSize: 15, fontFamily: mono ? FONT.monoMedium : FONT.regular, color: colors.ink, textAlignVertical: multiline ? "top" : "center" }}
          {...props}
        />
        {suffix ? <Txt color="muted">{suffix}</Txt> : null}
        {trailing}
      </View>
      <FieldNote error={error} helper={helper} />
    </View>
  );
});

const p2 = (n: number) => String(n).padStart(2, "0");

/** A date (`yyyy-MM-dd`) or time (`HH:mm`) field that opens the system picker. */
export function PickerField({ mode, label, value, onChange, format, placeholder = "Elegir", min, max, error, helper, disabled }: {
  mode: "date" | "time"; label: string; value: string | null; onChange: (v: string) => void; format?: (v: string) => string; placeholder?: string; min?: string; max?: string; error?: string | null; helper?: ReactNode; disabled?: boolean;
}) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  // local noon: the picker works in the phone's zone and only the calendar day matters
  const day = (v: string) => new Date(`${v}T12:00:00`);
  const now = new Date();
  const current = mode === "date" ? (value ? day(value) : now) : (() => { const [h, m] = (value ?? `${now.getHours()}:${now.getMinutes()}`).split(":").map(Number); return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m); })();
  const text = value ? (format ? format(value) : value) : placeholder;
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">{label}</Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: error ? colors.alert : colors.outlineStrong, backgroundColor: pressed ? colors.field : colors.paper, opacity: disabled ? 0.5 : 1 })}
      >
        <Txt color={value ? "ink" : "muted"} style={{ flex: 1 }}>{text}</Txt>
        <PhosphorIcon name={mode === "date" ? "calendar-blank" : "clock"} color={colors.muted} />
      </Pressable>
      <FieldNote error={error} helper={helper} />
      {open ? (
        <DateTimePicker
          mode={mode}
          value={current}
          is24Hour
          minimumDate={min ? day(min) : undefined}
          maximumDate={max ? day(max) : undefined}
          onChange={(e, d) => {
            setOpen(false);
            if (e.type !== "set" || !d) return;
            onChange(mode === "date" ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` : `${p2(d.getHours())}:${p2(d.getMinutes())}`);
          }}
        />
      ) : null}
    </View>
  );
}
