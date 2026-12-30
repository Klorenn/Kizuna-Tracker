import { es } from "date-fns/locale";
import { View } from "react-native";
import { formatInZone, weekStart } from "@/domain/dates";
import { monthRowValue } from "@/domain/outings";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, EmptyState, ListCard, ListRow, Screen, SectionHeader } from "../ui";
import { loadMetas } from "./data";
import { GoalList } from "./GoalCard";
import { LoadFailed } from "./LoadFailed";
import { NewGoalSheet } from "./NewGoalSheet";

/** `/metas` */
export function MetasScreen() {
  const saved = useSaved(["metas"], loadMetas);
  return (
    <Screen title="Metas" back="/perfil" saved={saved}>
      {saved.data ? <Metas data={saved.data} onRetry={() => void saved.refresh()} /> : null}
    </Screen>
  );
}

function Metas({ data: { today, goals, habits, outings }, onRetry }: { data: Awaited<ReturnType<typeof loadMetas>>; onRetry: () => void }) {
  const { colors } = useTheme();
  const open = useOpen();
  const month = monthRowValue(outings);
  const weekly = goals.filter((g) => g.kind === "weekly");
  const total = goals.filter((g) => g.kind === "total");
  return (
    <>
      {month === null ? <LoadFailed onRetry={onRetry} /> : <ListCard><ListRow icon="map-trifold" label="Este mes" value={month} mono chevron onPress={() => open("/mapa")} /></ListCard>}
      {goals.length === 0 ? (
        <Card><EmptyState title="Aún no tienes metas" body="Una meta semanal o un total de check-ins te da algo concreto a qué apuntar." action={<NewGoalSheet habits={habits} />} /></Card>
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <SectionHeader label={`Esta semana · ${formatInZone(new Date(`${weekStart(today)}T12:00:00Z`), "UTC", "EEE d MMM", { locale: es })}`} />
            </View>
            <NewGoalSheet habits={habits} />
          </View>
          {weekly.length > 0 ? <Card bar={colors.accent} style={{ paddingVertical: 4, paddingLeft: 19, paddingRight: 16 }}><GoalList goals={weekly} /></Card> : null}
          {total.length > 0 ? (
            <View style={{ gap: 8 }}>
              <SectionHeader label="A largo plazo" />
              <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}><GoalList goals={total} /></Card>
            </View>
          ) : null}
        </>
      )}
    </>
  );
}
