import { Pressable, View } from "react-native";
import type { HabitColor } from "@/domain/habit-colors";
import { streakText } from "@/lib/profile-view";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

export type HabitStripItem = {
  id: string;
  name: string;
  color: HabitColor;
  streak: { value: number; unit: "days" | "weeks" };
  /** Last 7 days, oldest first. */
  week: { date: string; done: boolean }[];
};

/** "Tus hábitos": one row per active habit with its color, streak and last week. */
export function HabitStrip({ habits }: { habits: HabitStripItem[] }) {
  const { colors, habitColor } = useTheme();
  const open = useOpen();
  return (
    <View>
      {habits.map((h, i) => {
        const color = habitColor(h.color);
        const { value, unit } = h.streak;
        const streak = value > 0 ? `${value} ${streakText(value, unit)} de racha` : "Sin racha activa";
        const done = h.week.filter((d) => d.done).length;
        return (
          <Pressable
            key={h.id}
            accessibilityRole="button"
            accessibilityLabel={`${h.name}, ${streak}, ${done} de los últimos 7 días`}
            onPress={() => open(`/habitos/${h.id}`)}
            style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.line, backgroundColor: pressed ? colors.field : "transparent" })}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt numberOfLines={1}>{h.name}</Txt>
              <Txt v="small" color="muted">{streak}</Txt>
            </View>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {h.week.map((d) => <View key={d.date} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: d.done ? 1 : 0.2 }} />)}
            </View>
            <PhosphorIcon name="caret-right" size={18} color={colors.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}
