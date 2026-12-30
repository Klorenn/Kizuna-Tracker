import { useState } from "react";
import { progressPercent, splitByStatus, type BookView } from "@/app/(app)/libros/books-data";
import { BOOK_PAGES_ERROR, optionalTotal } from "@/components/logs/reading-form";
import { bookProgress, MAX_BOOK_AUTHOR, MAX_BOOK_TITLE } from "@/domain/logs";
import { bookDeleteCopy } from "@/lib/reading-books";
import { actions } from "../api/actions";
import { useSaved } from "../data/use-saved";
import { Button, ConfirmSheet, FieldNote, Input, Screen, Sheet, useToast } from "../ui";
import { loadBooks } from "./data";
import { FinishSheet, Library, shortDate } from "./Library";
import { NumberInput } from "./parts";
import { useLogAction } from "./use-log-action";

type Panel = { kind: "new" } | { kind: "edit" | "finish" | "delete"; book: BookView };

/** Leyendo / Terminados, with add, edit, finish, back to reading and delete. */
export function LibrosScreen() {
  const saved = useSaved(["libros"], loadBooks);
  const toast = useToast();
  const remove = useLogAction();
  const [panel, setPanel] = useState<Panel | null>(null);
  const books = saved.data?.books ?? [];
  const { open, finished } = splitByStatus(books);
  const pages = (b: BookView) => (b.pages > 0 ? `${b.pages} pág.` : null);
  const hint = (b: BookView, text: string) => (b.author ? `${b.author} · ${text}` : text);
  const close = () => setPanel(null);
  const done = (message: string) => {
    close();
    toast(message);
  };
  return (
    <Screen title="Libros" back saved={saved} fixed>
      <Library
        saved={saved}
        icon="books"
        newLabel="Nuevo libro"
        blank={{ title: "Todavía no tienes libros", body: "Agrega el que estás leyendo. Las páginas se anotan al completar tu hábito de lectura." }}
        onNew={() => setPanel({ kind: "new" })}
        onOpen={(id) => setPanel({ kind: "edit", book: books.find((b) => b.id === id)! })}
        sections={[
          {
            label: "Leyendo",
            empty: "No estás leyendo ningún libro.",
            rows: open.map((b) => ({ id: b.id, title: b.title, hint: hint(b, bookProgress(b.currentPage, b.totalPages) ?? "Sin lecturas"), value: pages(b), monoValue: true, percent: b.totalPages ? progressPercent(b.currentPage, b.totalPages) : null })),
          },
          {
            label: "Terminados",
            empty: "Aún no terminas un libro.",
            rows: finished.map((b) => ({ id: b.id, title: b.title, hint: hint(b, b.finishedOn ? `Terminado el ${shortDate(b.finishedOn)}` : "Terminado"), value: pages(b), monoValue: true })),
          },
        ]}
      />
      {panel?.kind === "new" ? <BookFormSheet onClose={close} onDone={done} /> : null}
      {panel?.kind === "edit" ? (
        <BookFormSheet book={panel.book} onClose={close} onDone={done} onFinish={() => setPanel({ kind: "finish", book: panel.book })} onDelete={() => setPanel({ kind: "delete", book: panel.book })} />
      ) : null}
      {panel?.kind === "finish" ? (
        <FinishSheet heading="Marcar terminado" name={panel.book.title} dateLabel="Lo terminaste el" today={saved.data!.today} onSave={(date) => actions.registros.setBookFinished(panel.book.id, date)} onClose={close} onDone={done} />
      ) : null}
      {panel?.kind === "delete" ? (
        <ConfirmSheet
          open
          title={`¿Borrar ${panel.book.title}?`}
          body={bookDeleteCopy(panel.book.readings, panel.book.pages)}
          confirm="Borrar"
          error={remove.error}
          onConfirm={() => remove.run(() => actions.registros.deleteBook(panel.book.id), { success: () => done("Libro borrado") })}
          onClose={close}
        />
      ) : null}
    </Screen>
  );
}

function BookFormSheet({ book, onClose, onDone, onFinish, onDelete }: { book?: BookView; onClose: () => void; onDone: (message: string) => void; onFinish?: () => void; onDelete?: () => void }) {
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [total, setTotal] = useState(book?.totalPages ? String(book.totalPages) : "");
  const save = useLogAction();

  function submit() {
    const totalPages = optionalTotal(total);
    if (totalPages === undefined) return save.setError(BOOK_PAGES_ERROR);
    const input = { title, author: author.trim() === "" ? null : author, totalPages };
    void save.run<{ ok: true } | { ok: false; error: string }>(() => (book ? actions.registros.updateBook(book.id, input) : actions.registros.createBook(input)), {
      success: () => onDone(book ? "Libro guardado" : "Libro agregado"),
    });
  }

  return (
    <Sheet open title={book ? "Editar libro" : "Nuevo libro"} onClose={onClose}>
      <Input label="Título" value={title} maxLength={MAX_BOOK_TITLE} onChangeText={setTitle} />
      <Input label="Autor (opcional)" value={author} maxLength={MAX_BOOK_AUTHOR} onChangeText={setAuthor} />
      <NumberInput label="Páginas totales (opcional)" value={total} onChangeText={setTotal} />
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={submit} />
      {book ? (
        <>
          {book.status === "reading" ? (
            <Button label="Marcar terminado" variant="secondary" disabled={save.pending} onPress={onFinish} />
          ) : (
            <Button label="Volver a Leyendo" variant="secondary" disabled={save.pending} onPress={() => void save.run(() => actions.registros.setBookFinished(book.id, null), { success: () => onDone("Volvió a Leyendo") })} />
          )}
          <Button label="Borrar libro" variant="ghost" disabled={save.pending} onPress={onDelete} />
        </>
      ) : null}
    </Sheet>
  );
}
