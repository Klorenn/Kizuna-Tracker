import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { compactNumber, monthName, quantityText, type LogHabitRow } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel, monthOf } from "@/domain/calendar";
import { toHabitColor } from "@/domain/habit-colors";
import { lastMonths } from "@/domain/logs";
import { formatAmount, monthlyQuantity, progressLabel, quantitySeries, type QuantityConfig } from "@/domain/quantity";
import { weeklyTotals } from "@/domain/time";
import { loadQuantityData, quantityConfigOf } from "@/lib/logs-data";
import { ComparisonBars, WeekBars } from "../charts";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Card, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, EntryRow, EntryRows, Figure, Missing, UUID, useLogs, type LogsView } from "./logs";
import { Stat, StatRow } from "./parts";

type Data = Awaited<ReturnType<typeof loadQuantityData>>;
const NOTHING: Data = { entries: [], doneDates: [] };

export function CantidadScreen() {
  const { habitId } = useLocalSearchParams<{ habitId: string }>();
  // the sums are read by the person's own id, so a habit that is not theirs has none; the habit itself decides below
  const { saved, view } = useLogs<Data>(`cantidad-${habitId}`, async (c, u, from) => (UUID.test(habitId) ? loadQuantityData(c as never, u, habitId, from) : NOTHING));
  const habit = view?.logHabits.find((h) => h.id === habitId && h.log_type === "quantity");
  const config = habit ? quantityConfigOf(habit) : null;
  return (
    <Screen title={habit?.name ?? "Cantidad"} back="/resumen" saved={saved}>
      {view ? habit && config ? <Content v={view} habit={habit} config={config} /> : <Missing /> : null}
    </Screen>
  );
}

function Content({ v, habit, config }: { v: LogsView<Data>; habit: LogHabitRow; config: QuantityConfig }) {
  const { colors } = useTheme();
  const entries = v.within(v.data.entries);
  const doneDates = v.data.doneDates.filter((d) => d >= v.from);
  const color = toHabitColor(habit.color);
  const now = monthlyQuantity(entries, doneDates, v.month, config);
  const prev = monthlyQuantity(entries, doneDates, v.prevMonth, config);
  const series = quantitySeries(entries, doneDates, lastMonths(v.month, v.range), config);
  const { short, unitName, perDay } = quantityText(config);
  const weeks = weeklyTotals(entries.map((e) => ({ date: e.date, value: e.amount })), v.month);
  const totals = new Map<string, number>();
  for (const e of entries) if (monthOf(e.date) === v.month) totals.set(e.date, (totals.get(e.date) ?? 0) + e.amount);
  const reached = new Set(doneDates);
  const list = [...totals].sort(([a], [b]) => b.localeCompare(a));
  return (
    <Blocks>
      {v.stepper}
      <Card pad style={{ gap: 16 }}>
        <StatRow>
          <Stat label="Promedio por día" value={perDay(now)} caption={`${v.prevName}: ${perDay(prev)}`} />
          <Stat label="Días cumplidos" value={now.reached} caption={`${v.prevName}: ${prev.reached}`} />
        </StatRow>
        <StatRow>
          <Stat label="Mejor día" value={now.bestDay ? formatAmount(now.bestDay.total, config) : "-"} caption={now.bestDay ? dayLabel(now.bestDay.date) : "Sin sumas este mes"} />
          <Stat label="Días con sumas" value={now.days} caption={`${v.prevName}: ${prev.days}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label="Promedio por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.average }))} color={color} format={short} label={`Promedio por día y por mes, en ${unitName}`} current={v.month} />
      </Card>
      <SectionHeader label="Días cumplidos por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.reached }))} color={color} format={compactNumber} label="Días cumplidos por mes" current={v.month} />
      </Card>
      <SectionHeader label={`Semanas de ${monthName(v.month).toLowerCase()}`} />
      <Card pad style={{ gap: 8 }}>
        <WeekBars data={weeks} color={color} format={short} label={`Total por semana, en ${unitName}`} />
        <Txt v="small" color="muted">{`Total por semana, en ${unitName}.`}</Txt>
      </Card>
      <SectionHeader label="Días del mes" />
      <EntryRows
        title="Todavía no hay sumas este mes."
        body="Cuando sumes desde Hoy, verás aquí tus días."
        rows={list.map(([date, total]) => (
          <EntryRow
            key={date}
            title={dayLabel(date)}
            right={
              <>
                <Figure>{progressLabel(total, config)}</Figure>
                {reached.has(date) ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <PhosphorIcon name="check-circle" size={16} color={colors.ink} />
                    <Txt v="small">Meta</Txt>
                  </View>
                ) : null}
              </>
            }
          />
        ))}
      />
    </Blocks>
  );
}
