import { View } from "react-native";
import type { GoalView } from "@/lib/goal-view";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Cat } from "../components/Cat";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, IconButton, ProgressBar, ProgressRing, Txt } from "../ui";

export type { GoalView };

/** One goal row. Weekly: name, "1 de 4" and a bar. Total: name, detail and a ring. */
export function GoalCard({ goal, archivable = true }: { goal: GoalView; archivable?: boolean }) {
  const { colors, habitColor } = useTheme();
  const archive = useAction();
  const pct = goal.target === 0 ? 0 : Math.min(100, (goal.current / goal.target) * 100);
  const late = goal.status === "overdue" ? " · Vencida" : "";
  const color = habitColor(goal.color);
  return (
    <View style={{ gap: 4, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {goal.kind === "weekly" ? (
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Txt v="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{goal.title}</Txt>
              <Txt v="monoSmall" color="muted">{`${goal.progressLabel ?? `${goal.current} de ${goal.target}`}${late}`}</Txt>
            </View>
            <ProgressBar value={pct} color={color} label={`Progreso de ${goal.title}`} />
          </View>
        ) : (
          <>
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="bodyMedium">{goal.title}</Txt>
              <Txt v="monoSmall" color="muted">{`${goal.detail ?? ""}${late}`}</Txt>
            </View>
            <ProgressRing value={pct} label={`${Math.round(pct)}% de ${goal.title}`} color={color} />
          </>
        )}
        {archivable ? <IconButton icon="archive" label={`Archivar meta ${goal.title}`} disabled={archive.pending} onPress={() => void archive.run(() => actions.metas.archiveGoal(goal.id))} /> : null}
      </View>
      {goal.status === "done" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Cat accent={colors.cat} asset="jump" size={40} />
          <Txt v="smallMedium" color="accent">Meta cumplida</Txt>
        </View>
      ) : null}
      <FieldNote error={archive.error} />
    </View>
  );
}

/** Goal rows with a hairline between them. */
export function GoalList({ goals, archivable }: { goals: GoalView[]; archivable?: boolean }) {
  const { colors } = useTheme();
  return goals.map((g, i) => (
    <View key={g.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.line } : null}>
      <GoalCard goal={g} archivable={archivable} />
    </View>
  ));
}
