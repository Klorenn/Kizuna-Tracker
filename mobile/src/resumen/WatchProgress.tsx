import { currentSeries, seriesProgressText } from "@/components/logs/progress-view";
import { monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import type { LocalDate } from "@/domain/types";
import { monthlyWatch, type MediaItem, type WatchEntry } from "@/domain/watch";
import { logEntryHref } from "@/lib/log-text";
import { ListCard, Txt } from "../ui";
import { ProgressLineRow, ProgressLink, ProgressStats, Stat, TodayEntryLink } from "./parts";

export { currentSeries };

/**
 * Habit detail > PROGRESO for a series and movies habit: movies and episodes of the month against the last, the series in
 * progress ("Viendo: Dark · 5 de 26 episodios") and the links.
 */
export function WatchProgress({ habitId, month, today, media, entries, todayEntry, seenEpisodes }: {
  habitId: string;
  month: MonthKey;
  today: LocalDate;
  media: MediaItem[];
  entries: WatchEntry[];
  /** Today's check-in and whether it already has a title; null without a check-in today. */
  todayEntry: { logged: boolean } | null;
  /** Episodes of the series in progress seen since ever (the window of `entries` may miss old ones). */
  seenEpisodes?: number | null;
}) {
  const prevMonth = shiftMonth(month, -1);
  const prevName = monthTitle(prevMonth).name;
  const now = monthlyWatch(entries, media, month);
  const prev = monthlyWatch(entries, media, prevMonth);
  const series = currentSeries(media, entries);
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Películas este mes" value={now.movies} caption={`${prevName}: ${prev.movies}`} />
        <Stat label="Episodios este mes" value={now.episodes} caption={`${prevName}: ${prev.episodes}`} />
      </ProgressStats>
      {series ? (
        <ProgressLineRow icon="television" muted="Viendo">
          <Txt>
            {`${series.title} · `}
            <Txt v="mono" style={{ fontSize: 13 }}>{seriesProgressText(series, entries, seenEpisodes)}</Txt>
          </Txt>
        </ProgressLineRow>
      ) : null}
      {todayEntry ? <TodayEntryLink href={logEntryHref(habitId, "watch", today)} logged={todayEntry.logged} /> : null}
      <ProgressLink href="/series" label="Series y películas" />
      <ProgressLink href="/resumen/series" label="Ver series por mes" />
    </ListCard>
  );
}
