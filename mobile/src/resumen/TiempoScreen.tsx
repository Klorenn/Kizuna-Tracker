import { colorOf, hours, monthName } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel, monthOf } from "@/domain/calendar";
import { lastMonths } from "@/domain/logs";
import { formatDuration, monthlyTime, timeSeries, weeklyTotals, type TimeEntry } from "@/domain/time";
import { loadTimeData } from "@/lib/logs-data";
import { ComparisonBars, WeekBars } from "../charts";
import { Card, Screen, SectionHeader } from "../ui";
import { Blocks, EntryRow, EntryRows, Figure, useLogs, type LogsView } from "./logs";
import { Stat, StatRow } from "./parts";

export function TiempoScreen() {
  const { saved, view } = useLogs<TimeEntry[]>("tiempo", (c, u, from) => loadTimeData(c as never, u, from));
  return (
    <Screen title="Tiempo" back="/resumen" saved={saved}>
      {view ? <Content v={view} /> : null}
    </Screen>
  );
}

function Content({ v }: { v: LogsView<TimeEntry[]> }) {
  const entries = v.within(v.data);
  const color = colorOf(v.timeHabit);
  const now = monthlyTime(entries, v.month);
  const prev = monthlyTime(entries, v.prevMonth);
  const series = timeSeries(entries, lastMonths(v.month, v.range));
  const weeks = weeklyTotals(entries.map((e) => ({ date: e.date, value: e.minutes })), v.month);
  const list = entries.filter((e) => monthOf(e.date) === v.month).sort((a, b) => b.date.localeCompare(a.date));
  const name = monthName(v.month).toLowerCase();
  const perDay = (m: typeof now) => (m.days === 0 ? "-" : formatDuration(m.averagePerDay));
  return (
    <Blocks>
      {v.stepper}
      <Card pad style={{ gap: 16 }}>
        <StatRow>
          <Stat label="Tiempo" value={formatDuration(now.minutes)} caption={`${v.prevName}: ${formatDuration(prev.minutes)}`} />
          <Stat label="Por día" value={perDay(now)} caption={`${v.prevName}: ${perDay(prev)}`} />
        </StatRow>
        <StatRow>
          <Stat label="Pomodoros" value={now.pomodoros} caption={`${v.prevName}: ${prev.pomodoros}`} />
          <Stat label="Días con tiempo" value={now.days} caption={`${v.prevName}: ${prev.days}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label="Tiempo por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.minutes }))} color={color} format={hours} label="Tiempo por mes" current={v.month} />
      </Card>
      <SectionHeader label={`Semanas de ${name}`} />
      <Card pad>
        <WeekBars data={weeks} color={color} format={hours} label={`Tiempo por semana de ${name}`} />
      </Card>
      <SectionHeader label="Registros del mes" />
      <EntryRows
        title="Todavía no hay tiempo registrado este mes."
        body="Cuando registres tiempo o termines un pomodoro, lo verás aquí."
        habitId={v.timeHabit?.id}
        rows={list.map((e, i) => (
          <EntryRow
            key={`${e.date}-${i}`}
            oneLine
            title={e.topic ?? "Sin tema"}
            sub={dayLabel(e.date)}
            right={
              <Figure>
                {formatDuration(e.minutes)}
                {e.pomodoros > 0 ? <Figure muted>{`\n${e.pomodoros} ${e.pomodoros === 1 ? "pomodoro" : "pomodoros"}`}</Figure> : null}
              </Figure>
            }
          />
        ))}
      />
    </Blocks>
  );
}
