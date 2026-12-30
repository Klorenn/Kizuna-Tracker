import { View } from "react-native";
import type { activityGrid } from "@/lib/profile-view";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

type Grid = ReturnType<typeof activityGrid>;

/** Rows are Monday to Sunday; only three are labeled to keep it quiet. */
const WEEKDAYS = ["L", "", "", "J", "", "", "D"];
const LEVELS = ["heat0", "heat1", "heat2", "heat3", "heat4"] as const;

/** Perfil "Actividad": every habit together over the last weeks, one square per day (see activityGrid). */
export function ActivityHeatmap({ grid, today }: { grid: Grid; today: string }) {
  const { colors } = useTheme();
  const weeks = grid.weeks.length;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="mono" style={{ fontSize: 22, lineHeight: 26 }}>{grid.total}</Txt>
        <Txt v="small" color="muted">
          {`${grid.total === 1 ? "check-in" : "check-ins"} · ${grid.activeDays} ${grid.activeDays === 1 ? "día activo" : "días activos"}`}
        </Txt>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={`${grid.total} check-ins en ${grid.activeDays} días de las últimas ${weeks} semanas`} style={{ gap: 4 }}>
        <View style={{ height: 16, flexDirection: "row", gap: 3, paddingLeft: 17 }}>
          {grid.monthLabels.map((m, i) => (
            <View key={i} style={{ flex: 1 }}>{m ? <Txt v="monoSmall" color="muted" numberOfLines={1} style={{ position: "absolute", left: 0, width: 40 }}>{m}</Txt> : null}</View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 3 }}>
          <View style={{ width: 14, gap: 3 }}>
            {WEEKDAYS.map((d, i) => (
              <View key={i} style={{ flex: 1, justifyContent: "center" }}>{d ? <Txt v="monoSmall" color="muted">{d}</Txt> : null}</View>
            ))}
          </View>
          {grid.weeks.map((col, i) => (
            <View key={i} style={{ flex: 1, gap: 3 }}>
              {col.map((c) => (
                <View
                  key={c.date}
                  style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: c.future ? "transparent" : colors[LEVELS[c.level]], borderWidth: c.date === today ? 1.5 : 0, borderColor: colors.outlineStrong }}
                />
              ))}
            </View>
          ))}
        </View>
      </View>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
        <Txt v="label" color="muted">Menos</Txt>
        {LEVELS.map((l) => <View key={l} style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors[l] }} />)}
        <Txt v="label" color="muted">Más</Txt>
      </View>
    </View>
  );
}
