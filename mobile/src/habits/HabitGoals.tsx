import { View } from "react-native";
import type { GoalsResult } from "@/lib/goals-data";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, SectionHeader } from "../ui";
import { GoalList } from "./GoalCard";
import { LoadFailed } from "./LoadFailed";

/** "Meta" of a habit's page. A failed read is a retry line, never goals with zero progress; no goals draws nothing. */
export function HabitGoals({ result, onRetry }: { result: GoalsResult; onRetry: () => void }) {
  const open = useOpen();
  const { colors } = useTheme();
  if (result.ok && result.goals.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label="Meta" action="Ver metas" onAction={() => open("/metas")} />
      {result.ok ? (
        <Card bar={colors.accent} style={{ paddingVertical: 4, paddingLeft: 19, paddingRight: 16 }}><GoalList goals={result.goals} archivable={false} /></Card>
      ) : (
        <LoadFailed onRetry={onRetry} />
      )}
    </View>
  );
}
