import { Pressable, View } from "react-native";
import { monthTitle, type MonthKey } from "@/domain/calendar";
import type { HabitColor } from "@/domain/habit-colors";
import type { MonthOverview, OverviewCell } from "@/lib/calendar-days";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

const days = (n: number) => (n === 1 ? "día" : "días");
/** Alpha of the accent2 ramp (every habit at once): 26, 48, 72 and 100 %. */
const RAMP = ["", "42", "7a", "b8", ""];

/** "Ver por meses": a mini heatmap per month with its totals; a tile opens that month (`onPick`). */
export function MonthOverviewGrid({ items, mode, color, onPick }: { items: { overview: MonthOverview; selected: boolean }[]; mode: "single" | "all"; color?: HabitColor; onPick: (month: MonthKey) => void }) {
  const { colors, radius, habitColor } = useTheme();
  function fill(c: OverviewCell) {
    if (!c.inMonth) return null;
    if (c.future) return { borderWidth: 1, borderColor: colors.line };
    // before the habit existed: neither a missed day nor a future one
    if (c.beforeStart) return { borderWidth: 1, borderStyle: "dashed", borderColor: colors.outlineStrong, opacity: 0.55 } as const;
    if (c.level === 0) return { backgroundColor: colors.line };
    return { backgroundColor: mode === "single" ? habitColor(color) : `${colors.accent2}${RAMP[c.level]}` };
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -6 }}>
      {items.map(({ overview: o, selected }) => {
        const t = monthTitle(o.month);
        const label =
          o.daysDone === 0
            ? `${t.name} ${t.year}: sin registros`
            : `${t.name} ${t.year}: ${o.daysDone} ${days(o.daysDone)} ${mode === "all" ? "con registro" : "completados"}, mejor racha de ${o.bestRun} ${days(o.bestRun)}`;
        return (
          <View key={o.month} style={{ width: "50%", padding: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onPick(o.month)}
              style={({ pressed }) => ({ flex: 1, gap: 10, padding: 12, borderRadius: radius.lg, borderWidth: selected ? 2 : 1, borderColor: selected ? colors.accent : colors.line, backgroundColor: pressed ? colors.field : colors.surface })}
            >
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <Txt v="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{t.name}</Txt>
                <Txt v="monoSmall" color="muted">{t.year}</Txt>
              </View>
              <View style={{ gap: 3 }}>
                {o.cells.map((week) => (
                  <View key={week[0].date} style={{ flexDirection: "row", gap: 3 }}>
                    {week.map((c) => <View key={c.date} style={[{ flex: 1, aspectRatio: 1, borderRadius: 3 }, fill(c)]} />)}
                  </View>
                ))}
              </View>
              {o.daysDone === 0 ? (
                <Txt v="small" color="muted">Sin registros</Txt>
              ) : (
                <View>
                  <Txt v="small" color="muted"><Txt v="monoSmall">{o.daysDone}</Txt> {days(o.daysDone)}</Txt>
                  <Txt v="small" color="muted">Mejor racha <Txt v="monoSmall">{o.bestRun}</Txt></Txt>
                </View>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
