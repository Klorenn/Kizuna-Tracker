import { View } from "react-native";
import { bookPageHint, currentBook } from "@/components/logs/progress-view";
import { monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import { monthlyReading, type Book, type ReadingEntry } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { logEntryHref } from "@/lib/log-text";
import { ListCard, Txt } from "../ui";
import { ProgressLineRow, ProgressLink, ProgressStats, Stat, TodayEntryLink } from "./parts";

export { bookPageHint, currentBook, TodayEntryLink };
export { Stat as ProgressStat };

/** Habit detail > PROGRESO for a reading habit: this month vs the last, the current book, links. */
export function ReadingProgress({ habitId, month, today, books, entries, todayEntry, knownPage }: {
  habitId: string;
  month: MonthKey;
  today: LocalDate;
  books: Book[];
  entries: ReadingEntry[];
  /** Today's check-in and whether it already has a reading; null without a check-in today. */
  todayEntry: { logged: boolean } | null;
  /** Last page reached in the current book when its entries fall before the window. */
  knownPage?: number | null;
}) {
  const now = monthlyReading(entries, books, month);
  const prev = monthlyReading(entries, books, shiftMonth(month, -1));
  const prevName = monthTitle(shiftMonth(month, -1)).name;
  const book = currentBook(books, entries);
  const hint = book ? bookPageHint(book, entries, knownPage ?? null) : null;
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Páginas este mes" value={now.pages} caption={`${prevName}: ${prev.pages}`} />
        <Stat label="Libros terminados" value={now.booksFinished.length} caption={`${prevName}: ${prev.booksFinished.length}`} />
      </ProgressStats>
      {book ? (
        <ProgressLineRow icon="book-open">
          <View>
            <Txt numberOfLines={1}>{book.title}</Txt>
            <Txt v="small" color="muted">Leyendo</Txt>
            {hint ? <Txt v="mono" style={{ fontSize: 13 }}>{hint}</Txt> : null}
          </View>
        </ProgressLineRow>
      ) : null}
      {todayEntry ? <TodayEntryLink href={logEntryHref(habitId, "reading", today)} logged={todayEntry.logged} /> : null}
      <ProgressLink href="/libros" label="Libros" />
      <ProgressLink href="/resumen/lectura" label="Ver lectura por mes" />
    </ListCard>
  );
}
