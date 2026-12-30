import { Pressable, View } from "react-native";
import type { Weekday } from "@/domain/types";
import { ALL_WEEKDAYS, WEEKDAY_NAME, WEEKDAY_SHORT, toggleWeekday } from "@/domain/weekdays";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

/** L M X J V S D toggles. The last day on cannot be turned off. */
export function WeekdayPicker({ value, onChange }: { value: readonly Weekday[]; onChange: (days: Weekday[]) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <View accessibilityLabel="Días de la semana" style={{ flexDirection: "row", justifyContent: "space-between", gap: 4 }}>
        {ALL_WEEKDAYS.map((d) => {
          const on = value.includes(d);
          return (
            <Pressable
              key={d}
              accessibilityRole="togglebutton"
              accessibilityLabel={WEEKDAY_NAME[d]}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(toggleWeekday(value, d))}
              style={{ width: 44, height: 44, flexShrink: 1, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: on ? colors.accent : colors.outlineStrong, backgroundColor: on ? colors.accent : colors.surface }}
            >
              <Txt v="bodyMedium" color={on ? "onAccent" : "muted"}>{WEEKDAY_SHORT[d]}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Txt v="small" color="muted">Los otros días descansa: no corta tu racha.</Txt>
    </View>
  );
}
