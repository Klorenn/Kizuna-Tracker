import { Pressable, View } from "react-native";
import { HABIT_COLORS, HABIT_COLOR_LABEL, type HabitColor } from "@/domain/habit-colors";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

/** Habit identity color: one row of 8 swatches. The choice is a ring, a check and its name, never color alone. */
export function ColorPicker({ value, onChange }: { value: HabitColor; onChange: (v: HabitColor) => void }) {
  const { colors, habitColor } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">
        Color <Txt v="small" color="muted">· {HABIT_COLOR_LABEL[value]}</Txt>
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={`Color · ${HABIT_COLOR_LABEL[value]}`} style={{ flexDirection: "row", marginHorizontal: -8 }}>
        {HABIT_COLORS.map((color) => {
          const on = color === value;
          return (
            <Pressable key={color} accessibilityRole="radio" accessibilityLabel={HABIT_COLOR_LABEL[color]} accessibilityState={{ checked: on }} onPress={() => onChange(color)} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}>
              <View style={{ padding: 2, borderRadius: 20, borderWidth: 2, borderColor: on ? colors.accent : "transparent" }}>
                <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: habitColor(color) }}>
                  {on ? <PhosphorIcon name="check" size={16} weight="bold" color={colors.habitOn} /> : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
