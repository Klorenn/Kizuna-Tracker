import { forwardRef, useState, type ComponentRef } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import type { SetFields } from "@/lib/workout-form";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, Txt } from "../ui";

export type RepsField = ComponentRef<typeof TextInput>;

const Field = forwardRef<RepsField, TextInputProps & { width: number; invalid: boolean }>(function Field({ width, invalid, ...props }, ref) {
  const { colors, radius } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      ref={ref}
      autoComplete="off"
      placeholderTextColor={colors.muted}
      selectionColor={colors.accent}
      cursorColor={colors.accent}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{ flex: 1, maxWidth: width, height: 44, paddingVertical: 0, paddingHorizontal: focus ? 7 : 8, textAlign: "center", fontFamily: FONT.monoMedium, fontSize: 15, color: colors.ink, borderRadius: radius.md, borderWidth: focus ? 2 : 1, borderColor: invalid ? colors.alert : focus ? colors.accent : colors.outlineStrong, backgroundColor: colors.paper }}
      {...props}
    />
  );
});

/** One set: "1  [reps] × [kg] kg". Fields are text, so a half-typed "42," is fine. The ref is the reps field. */
export const SetRow = forwardRef<RepsField, {
  /** 1-based */
  index: number;
  exerciseName: string;
  value: SetFields;
  onChange: (next: SetFields) => void;
  /** Absent when it is the only set. */
  onRemove?: () => void;
  /** The field the last save refused. */
  invalid?: "reps" | "kg";
}>(function SetRow({ index, exerciseName, value, onChange, onRemove, invalid }, ref) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="mono" color="muted" style={{ width: 20, fontSize: 13, textAlign: "right" }}>{index}</Txt>
      <Field
        ref={ref}
        width={84}
        invalid={invalid === "reps"}
        accessibilityLabel={`Repeticiones de la serie ${index} de ${exerciseName}`}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="reps"
        value={value.reps}
        onChangeText={(t) => onChange({ ...value, reps: t.replace(/\D/g, "") })}
      />
      <Txt color="muted">×</Txt>
      <Field
        width={104}
        invalid={invalid === "kg"}
        accessibilityLabel={`Peso en kilos de la serie ${index} de ${exerciseName}`}
        keyboardType="decimal-pad"
        maxLength={6}
        placeholder="kg"
        value={value.kg}
        onChangeText={(t) => onChange({ ...value, kg: t.replace(/[^\d.,]/g, "") })}
      />
      <Txt v="small" color="muted">kg</Txt>
      <View style={{ width: 44, marginLeft: "auto" }}>{onRemove ? <IconButton icon="minus" label={`Quitar la serie ${index} de ${exerciseName}`} onPress={onRemove} /> : null}</View>
    </View>
  );
});
