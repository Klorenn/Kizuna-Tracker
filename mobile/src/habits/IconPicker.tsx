import { Pressable, View } from "react-native";
import { ICON_LABEL } from "@/components/habit-labels";
import { HABIT_ICONS, type IconKey } from "@/domain/presets";
import { useTheme } from "../theme/ThemeProvider";
import { HabitIcon } from "./HabitIcon";

/** Every habit icon, six per row. */
export function IconPicker({ value, onChange }: { value: IconKey; onChange: (v: IconKey) => void }) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Ícono" style={{ flexDirection: "row", flexWrap: "wrap", margin: -4 }}>
      {HABIT_ICONS.map((name) => {
        const on = name === value;
        return (
          <View key={name} style={{ width: `${100 / 6}%`, padding: 4 }}>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={ICON_LABEL[name]}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(name)}
              style={{ height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1.5, borderColor: on ? colors.accent : "transparent", backgroundColor: on ? colors.accentSoft : colors.field }}
            >
              <HabitIcon name={name} color={on ? colors.accent : colors.ink} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
