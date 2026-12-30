import { colorOf, compactNumber } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel, monthOf } from "@/domain/calendar";
import { bookProgress, lastMonths, monthlyReading, pagesRead, readingSeries } from "@/domain/logs";
import { loadReadingData } from "@/lib/logs-data";
import { ComparisonBars } from "../charts";
import { useOpen } from "../nav/open-path";
import { Card, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, EntryRow, EntryRows, Figure, useLogs, type LogsView } from "./logs";
import { Stat, StatRow } from "./parts";

type Data = Awaited<ReturnType<typeof loadReadingData>>;

export function LecturaScreen() {
  const { saved, view } = useLogs<Data>("lectura", (c, u, from) => loadReadingData(c as never, u, from));
  return (
    <Screen title="Lectura" back="/resumen" saved={saved}>
      {view ? <Content v={view} /> : null}
    </Screen>
  );
}

function Content({ v }: { v: LogsView<Data> }) {
  const open = useOpen();
  const { books } = v.data;
  const entries = v.within(v.data.entries);
  const color = colorOf(v.readingHabit);
  const now = monthlyReading(entries, books, v.month);
  const prev = monthlyReading(entries, books, v.prevMonth);
  const series = readingSeries(entries, books, lastMonths(v.month, v.range));
  const byId = new Map(books.map((b) => [b.id, b]));
  const list = entries.filter((e) => monthOf(e.date) === v.month).sort((a, b) => b.date.localeCompare(a.date) || b.toPage - a.toPage);
  return (
    <Blocks>
      {v.stepper}
      <Card pad>
        <StatRow>
          <Stat label="Páginas" value={now.pages} caption={`${v.prevName}: ${prev.pages}`} />
          <Stat label="Días" value={now.days} caption={`${v.prevName}: ${prev.days}`} />
          <Stat label="Libros" value={now.booksFinished.length} caption={`${v.prevName}: ${prev.booksFinished.length}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label="Páginas por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.pages }))} color={color} format={compactNumber} label="Páginas por mes" current={v.month} />
      </Card>
      <SectionHeader label="Libros terminados por mes" />
      <Card pad>
        <ComparisonBars data={series.map((s) => ({ month: s.month, value: s.books }))} color={color} format={compactNumber} label="Libros terminados por mes" current={v.month} />
      </Card>
      <SectionHeader label="Terminados" action="Libros" onAction={() => open("/libros")} />
      <Card pad style={{ gap: 8 }}>
        {now.booksFinished.length > 0 ? now.booksFinished.map((b) => <Txt key={b.id}>{b.title}</Txt>) : <Txt v="small" color="muted">Ningún libro terminado este mes.</Txt>}
      </Card>
      <SectionHeader label="Lecturas del mes" />
      <EntryRows
        title="Todavía no hay lecturas este mes."
        body="Cuando registres qué leíste, lo verás aquí."
        habitId={v.readingHabit?.id}
        rows={list.map((e, i) => {
          const book = byId.get(e.bookId);
          return (
            <EntryRow
              key={`${e.date}-${i}`}
              oneLine
              title={book?.title ?? "Libro"}
              sub={[dayLabel(e.date), bookProgress(e.toPage, book?.totalPages ?? null)].filter(Boolean).join(" · ")}
              right={
                <Figure muted>
                  {`${e.fromPage} → ${e.toPage}\n`}
                  <Figure>{`${pagesRead(e)} pág.`}</Figure>
                </Figure>
              }
            />
          );
        })}
      />
    </Blocks>
  );
}
