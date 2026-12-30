import { View } from "react-native";
import type { FriendHabit } from "@/lib/friend-profile-data";
import { streakText } from "@/lib/profile-view";
import { useTheme } from "../theme/ThemeProvider";
import { ListCard, Txt } from "../ui";
import { Dot, useSoft } from "./parts";

/** "Sus hábitos" on a friend's profile: read-only rows (their habit pages are not yours to open). */
export function FriendHabitList({ habits }: { habits: FriendHabit[] }) {
  const { habitColor } = useTheme();
  const soft = useSoft();
  return (
    <ListCard>
      {habits.map((h) => {
        const color = habitColor(h.color);
        return (
          <View key={h.id} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Dot color={color} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt numberOfLines={1}>{h.name}</Txt>
              {h.streak.value > 0 ? (
                <Txt v="small" color="muted">
                  <Txt v="mono" style={{ fontSize: 13, lineHeight: 19 }}>{h.streak.value}</Txt>
                  {` ${streakText(h.streak.value, h.streak.unit)} de racha`}
                </Txt>
              ) : (
                <Txt v="small" color="muted">Sin racha activa</Txt>
              )}
            </View>
            <View accessible accessibilityRole="image" accessibilityLabel={`${h.week.filter((d) => d.done).length} de los últimos 7 días`} style={{ flexDirection: "row", gap: 3 }}>
              {h.week.map((d) => <Dot key={d.date} size={8} color={d.done ? color : soft(color)} />)}
            </View>
          </View>
        );
      })}
    </ListCard>
  );
}
