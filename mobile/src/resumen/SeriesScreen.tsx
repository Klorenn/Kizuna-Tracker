import { compactNumber, colorOf, monthName } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel, monthOf } from "@/domain/calendar";
import { lastMonths } from "@/domain/logs";
import { weeklyTotals } from "@/domain/time";
import { entryMinutes, monthlyWatch, watchSeries } from "@/domain/watch";
import { watchLine } from "@/lib/log-text";
import { loadWatchData } from "@/lib/logs-data";
import { ComparisonBars, WeekBars } from "../charts";
import { useOpen } from "../nav/open-path";
import { Card, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, EntryRow, EntryRows, useLogs, type LogsView } from "./logs";
import { Stat, StatRow } from "./parts";

type Data = Awaited<ReturnType<typeof loadWatchData>>;

export function SeriesScreen() {
  const { saved, view } = useLogs<Data>("series", (c, u, from) => loadWatchData(c as never, u, from));
  return (
    <Screen title="Series y películas" back="/resumen" saved={saved}>
      {view ? <Content v={view} /> : null}
    </Screen>
  );
}

function Content({ v }: { v: LogsView<Data> }) {
  const open = useOpen();
  const { media } = v.data;
  const entries = v.within(v.data.entries);
  const color = colorOf(v.watchHabit);
  const now = monthlyWatch(entries, media, v.month);
  const prev = monthlyWatch(entries, media, v.prevMonth);
  const series = watchSeries(entries, media, lastMonths(v.month, v.range));
  const weeks = weeklyTotals(entries.map((e) => ({ date: e.date, value: e.episodes ?? 0 })), v.month);
  const byId = new Map(media.map((m) => [m.id, m]));
  const list = entries.filter((e) => monthOf(e.date) === v.month).sort((a, b) => b.date.localeCompare(a.date));
  const finished = media
    .filter((m) => m.status === "finished" && m.finishedOn !== null && monthOf(m.finishedOn) === v.month)
    .sort((a, b) => (a.finishedOn as string).localeCompare(b.finishedOn as string));
  return (
    <Blocks>
      {v.stepper}
      <Card pad>
        <StatRow>
          <Stat label="Películas" value={now.movies} caption={`${v.prevName}: ${prev.movies}`} />
          <Stat label="Episodios" value={now.episodes} caption={`${v.prevName}: ${prev.episodes}`} />
          <Stat label="Días" value={now.days} caption={`${v.prevName}: ${prev.days}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label="Películas por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.movies }))} color={color} format={compactNumber} label="Películas terminadas por mes" current={v.month} />
      </Card>
      <SectionHeader label="Episodios por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.episodes }))} color={color} format={compactNumber} label="Episodios por mes" current={v.month} />
      </Card>
      <SectionHeader label={`Episodios de ${monthName(v.month).toLowerCase()} por semana`} />
      <Card pad>
        <WeekBars data={weeks} color={color} format={compactNumber} label="Episodios por semana" />
      </Card>
      <SectionHeader label="Terminadas" action="Series y películas" onAction={() => open("/series")} />
      <Card pad style={{ gap: 8 }}>
        {finished.length > 0 ? (
          finished.map((m) => (
            <StatRow key={m.id}>
              <Txt style={{ flex: 1 }}>{m.title}</Txt>
              <Txt v="small" color="muted">{m.kind === "movie" ? "Película" : "Serie"}</Txt>
            </StatRow>
          ))
        ) : (
          <Txt v="small" color="muted">Ningún título terminado este mes.</Txt>
        )}
      </Card>
      <SectionHeader label="Registros del mes" />
      <EntryRows
        title="Todavía no hay series ni películas este mes."
        body="Cuando registres qué viste, lo verás aquí."
        habitId={v.watchHabit?.id}
        rows={list.map((e, i) => {
          const m = byId.get(e.mediaId);
          const line = watchLine({
            kind: "watch",
            title: m?.title ?? "Título",
            mediaKind: m?.kind ?? (e.episodes !== null ? "series" : "movie"),
            episodes: e.episodes,
            season: e.season,
            episodeTo: e.episodeTo,
            minutes: entryMinutes(e, m),
            completed: e.completed,
          });
          return <EntryRow key={`${e.date}-${i}`} title={line} sub={dayLabel(e.date)} />;
        })}
      />
    </Blocks>
  );
}
