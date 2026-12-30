import { useState } from "react";
import { View } from "react-native";
import { BOOK_PAGES_ERROR, optionalTotal } from "@/components/logs/reading-form";
import { MAX_BOOK_TITLE } from "@/domain/logs";
import type { PickerBook } from "@/lib/reading-books";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, Chip, ChipRow, FieldNote, Input, Txt } from "../ui";
import { chipTitle, Inset, NumberInput } from "./parts";

/** Chips of the books you are reading (last used first) and "Nuevo libro", which opens a small form. With no books it starts open. */
export function BookPicker({ books, value, onChange, onCreated }: { books: PickerBook[]; value: string | null; onChange: (id: string) => void; onCreated: (book: PickerBook) => void }) {
  const [adding, setAdding] = useState(books.length === 0);
  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  const create = useAction();

  function add() {
    const totalPages = optionalTotal(total);
    if (totalPages === undefined) return create.setError(BOOK_PAGES_ERROR);
    void create.run(() => actions.registros.createBook({ title, author: null, totalPages }), {
      success: (r) => {
        onCreated({ id: r.id, title: title.trim(), totalPages, nextFrom: 0 });
        setTitle("");
        setTotal("");
        setAdding(false);
      },
    });
  }

  return (
    <View style={{ gap: 8 }}>
      <Txt v="section" color="muted">Libro</Txt>
      <ChipRow>
        {books.map((b) => <Chip key={b.id} label={chipTitle(b.title)} selected={b.id === value} onPress={() => onChange(b.id)} />)}
        <Chip label="Nuevo libro" icon="plus" selected={adding} onPress={() => setAdding((a) => !a)} />
      </ChipRow>
      {adding ? (
        <Inset>
          <Input label="Título" value={title} maxLength={MAX_BOOK_TITLE} placeholder="Dune" onChangeText={setTitle} />
          <NumberInput label="Páginas totales (opcional)" value={total} onChangeText={setTotal} />
          <FieldNote error={create.error} />
          <Button label="Agregar libro" variant="secondary" pending={create.pending} onPress={add} />
        </Inset>
      ) : null}
    </View>
  );
}
