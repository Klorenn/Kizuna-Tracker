import { colorOf, compactNumber, monthName } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel, monthOf } from "@/domain/calendar";
import { CARDIO_KIND_LABEL, cardioSeries, cardioSummary, formatDistance, formatPace, monthlyCardio, paceTrend, type CardioEntry } from "@/domain/cardio";
import { lastMonths } from "@/domain/logs";
import { weeklyTotals } from "@/domain/time";
import { cardioKind } from "@/lib/log-cards";
import { loadCardioData } from "@/lib/logs-data";
import { ComparisonBars, ProgressLine, WeekBars } from "../charts";
import { Card, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, EntryRow, EntryRows, Figure, useLogs, type LogsView } from "./logs";
import { Stat, StatRow } from "./parts";

export function DistanciaScreen() {
  const { saved, view } = useLogs<CardioEntry[]>("distancia", (c, u, from) => loadCardioData(c as never, u, from));
  return (
    <Screen title={view ? cardioKind(view.within(view.data)).label : "Distancia"} back="/resumen" saved={saved}>
      {view ? <Content v={view} /> : null}
    </Screen>
  );
}

function Content({ v }: { v: LogsView<CardioEntry[]> }) {
  const entries = v.within(v.data);
  const color = colorOf(v.cardioHabit);
  const { kind } = cardioKind(entries);
  const now = monthlyCardio(entries, v.month);
  const prev = monthlyCardio(entries, v.prevMonth);
  const series = cardioSeries(entries, lastMonths(v.month, v.range));
  // bar labels in the unit people read: km with one decimal (metres for a swim)
  const dist = (m: number) => (kind === "swim" ? compactNumber(m) : compactNumber(Math.round(m / 100) / 10));
  const unit = kind === "swim" ? "m" : "km";
  const weeks = weeklyTotals(entries.map((e) => ({ date: e.date, value: e.distanceM })), v.month);
  const pace = paceTrend(entries);
  const list = entries.filter((e) => monthOf(e.date) === v.month).sort((a, b) => b.date.localeCompare(a.date));
  const longest = (m: typeof now) => (m.longestM > 0 ? formatDistance(m.longestM, kind) : "-");
  return (
    <Blocks>
      {v.stepper}
      <Card pad style={{ gap: 16 }}>
        <StatRow>
          <Stat label="Distancia" value={formatDistance(now.distanceM, kind)} caption={`${v.prevName}: ${formatDistance(prev.distanceM, kind)}`} />
          <Stat label="Salidas" value={now.outings} caption={`${v.prevName}: ${prev.outings}`} />
        </StatRow>
        <StatRow>
          <Stat label="Mejor ritmo" value={formatPace(now.bestPace)} caption={`${v.prevName}: ${formatPace(prev.bestPace)}`} />
          <Stat label="Salida más larga" value={longest(now)} caption={`${v.prevName}: ${longest(prev)}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label={`Distancia por mes (${unit})`} />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.distanceM }))} color={color} format={dist} label={`Distancia por mes, en ${unit}`} current={v.month} />
      </Card>
      <SectionHeader label={`Semanas de ${monthName(v.month).toLowerCase()} (${unit})`} />
      <Card pad>
        <WeekBars data={weeks} color={color} format={dist} label={`Distancia por semana, en ${unit}`} />
      </Card>
      <SectionHeader label="Ritmo por salida" />
      <Card pad style={{ gap: 8 }}>
        {pace.length > 0 ? (
          <>
            <ProgressLine data={pace.map((p) => ({ date: p.date, value: p.pace }))} color={color} label="Ritmo por salida" format={formatPace} lowerIsBetter />
            <Txt v="small" color="muted">Solo trotes de 1 km o más. Más arriba es más rápido.</Txt>
          </>
        ) : (
          <Txt v="small" color="muted">El ritmo aparece cuando registras un trote de 1 km o más.</Txt>
        )}
      </Card>
      <SectionHeader label="Salidas del mes" />
      <EntryRows
        title="Todavía no hay salidas este mes."
        body="Cuando registres cuánto avanzaste, lo verás aquí."
        habitId={v.cardioHabit?.id}
        rows={list.map((e) => <EntryRow key={e.id} title={CARDIO_KIND_LABEL[e.kind]} sub={dayLabel(e.date)} right={<Figure>{cardioSummary([e])}</Figure>} />)}
      />
    </Blocks>
  );
}
