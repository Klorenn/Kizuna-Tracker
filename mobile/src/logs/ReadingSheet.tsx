import { useState } from "react";
import { BOOK_PAGES_ERROR, readingEntry, readingTitle, toInt, type ReadingSheetMode } from "@/components/logs/reading-form";
import { pagesLabel, pagesRead } from "@/domain/logs";
import { announceReading, clearReading } from "@/lib/celebration-bus";
import type { PickerBook } from "@/lib/reading-books";
import { actions } from "../api/actions";
import { Button, Checkbox, FieldNote, Sheet, TextButton, Txt } from "../ui";
import { BookPicker } from "./BookPicker";
import { Cols, DeleteInline, Inset, Intro, NumberInput, useHoldCelebrations } from "./parts";
import { useLogAction } from "./use-log-action";
import { QUEUED_COPY, useLogSave, type LogTarget } from "./use-log-save";

export type { ReadingSheetMode };
type FormProps = { mode: ReadingSheetMode; target: LogTarget; books: PickerBook[]; onFinished: () => void; /** edit mode: after a save or delete, with the toast text */ onSaved?: (message: string) => void };

/** "¿Qué leíste hoy?". Render it only while open: the form starts from its props each time. */
export function ReadingSheet({ open, onClose, ...form }: Omit<FormProps, "onFinished"> & { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} title={readingTitle(form.mode)} onClose={onClose}>
      <ReadingForm {...form} onFinished={onClose} />
    </Sheet>
  );
}

export function ReadingForm({ mode, target, books: initialBooks, onFinished, onSaved }: FormProps) {
  const save = useLogSave(target);
  const total = useLogAction();
  const existing = mode.kind === "edit" ? mode.entry : null;
  const [books, setBooks] = useState(initialBooks);
  const [bookId, setBookId] = useState<string | null>(existing?.bookId ?? initialBooks[0]?.id ?? null);
  const book = books.find((b) => b.id === bookId) ?? null;
  const [from, setFrom] = useState(String(existing?.fromPage ?? book?.nextFrom ?? 0));
  const [to, setTo] = useState(existing ? String(existing.toPage) : "");
  // null = untouched: "Terminé este libro" follows "Hasta" reaching the book's total
  const [finishedChoice, setFinishedChoice] = useState<boolean | null>(null);
  const [addingTotal, setAddingTotal] = useState(false);
  const [totalDraft, setTotalDraft] = useState("");
  useHoldCelebrations(mode.kind === "checkin");

  const fromN = toInt(from);
  const toN = toInt(to);
  const pages = fromN !== null && toN !== null && toN >= fromN ? pagesRead({ fromPage: fromN, toPage: toN }) : null;
  // only for a reading being added: re-saving an old one that ends at the total must not re-stamp the finished date
  const finished = finishedChoice ?? (!existing && toN !== null && book?.totalPages != null && toN === book.totalPages);

  function addTotal() {
    const n = toInt(totalDraft);
    if (!book || n === null) return total.setError(BOOK_PAGES_ERROR);
    void total.run(() => actions.registros.setBookTotalPages(book.id, n), {
      success: () => {
        setBooks((list) => list.map((b) => (b.id === book.id ? { ...b, totalPages: n } : b)));
        setAddingTotal(false);
        setTotalDraft("");
      },
    });
  }

  function pick(id: string) {
    setBookId(id);
    setFinishedChoice(null);
    setAddingTotal(false);
    const b = books.find((x) => x.id === id);
    if (b && existing?.bookId !== id) setFrom(String(b.nextFrom));
    save.setError(null);
  }

  async function submit() {
    const r = readingEntry(book, fromN, toN, finished);
    if (!r.entry) return save.setError(r.error);
    const { entry } = r;
    const log = { type: "reading", input: entry, title: book!.title } as const;
    if (mode.kind === "edit") {
      void save.run(log, {
        success: (queued) => {
          onFinished();
          onSaved?.(queued ? QUEUED_COPY : "Lectura guardada");
        },
      });
      return;
    }
    // announced BEFORE the action: Hoy can read again before it resolves
    announceReading({ pages: pagesRead(entry), finishedTitle: entry.finished ? book!.title : null });
    if (!(await save.run(log, { check: true, success: onFinished }))) clearReading();
  }

  return (
    <>
      {mode.kind === "checkin" ? <Intro asset="read">Anota el libro y hasta qué página llegaste.</Intro> : null}
      <BookPicker
        books={books}
        value={bookId}
        onChange={pick}
        onCreated={(b) => {
          setBooks((list) => [b, ...list]);
          setBookId(b.id);
          setFrom("0");
        }}
      />
      <Cols>
        <NumberInput label="Desde" value={from} onChangeText={setFrom} />
        <NumberInput label="Hasta" value={to} onChangeText={setTo} />
      </Cols>
      <Txt v="mono" accessibilityLiveRegion="polite">{pages === null ? "-" : pagesLabel(pages)}</Txt>
      {book && book.totalPages === null ? (
        addingTotal ? (
          <Inset>
            <NumberInput label="Páginas totales" value={totalDraft} onChangeText={setTotalDraft} />
            <Button label="Añadir total" variant="secondary" pending={total.pending} onPress={addTotal} />
            <FieldNote error={total.error} />
          </Inset>
        ) : (
          <TextButton label="Añadir páginas totales" onPress={() => setAddingTotal(true)} />
        )
      ) : null}
      <Checkbox label="Terminé este libro" checked={finished} onChange={setFinishedChoice} />
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={() => void submit()} />
      {mode.kind === "checkin" ? (
        <Button label="Solo marcar" variant="secondary" disabled={save.pending} onPress={() => void save.run(null, { check: true, success: onFinished })} />
      ) : existing ? (
        <DeleteInline
          label="Borrar lectura"
          text="Se borrará la lectura de este día. Tu check-in no cambia."
          pending={save.pending}
          onConfirm={() =>
            void save.run({ type: "clear", what: "reading" }, {
              success: (queued) => {
                onFinished();
                onSaved?.(queued ? QUEUED_COPY : "Lectura borrada");
              },
            })
          }
        />
      ) : null}
    </>
  );
}
