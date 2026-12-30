import { MAX_PAGES } from "@/domain/logs";
import type { PickerBook } from "@/lib/reading-books";

/** Modes, titles and checks of the reading form. Pure: shared by the web and the native app. */
export type ReadingSheetMode =
  /** Hoy: "Guardar" checks the habit in and saves the reading; "Solo marcar" only checks it in. */
  | { kind: "checkin"; habitId: string }
  /** Any day with a check-in: add, edit or delete its reading. Never touches the check-in. */
  | { kind: "edit"; checkinId: string; entry: { bookId: string; fromPage: number; toPage: number } | null };

/** A whole number as typed, or null. */
export const toInt = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);

export const BOOK_PAGES_ERROR = `Las páginas del libro van de 1 a ${MAX_PAGES}.`;

/** The optional "Páginas totales" field: empty is null, anything but digits is undefined (not valid). */
export const optionalTotal = (raw: string): number | null | undefined => (raw.trim() === "" ? null : (toInt(raw) ?? undefined));

export function readingTitle(mode: ReadingSheetMode): string {
  if (mode.kind === "checkin") return "¿Qué leíste hoy?";
  return mode.entry ? "Editar lectura" : "Añadir lectura";
}

export function readingEntry(book: PickerBook | null, fromPage: number | null, toPage: number | null, finished: boolean) {
  if (!book) return { error: "Elige un libro o agrega uno nuevo." };
  if (fromPage === null || toPage === null) return { error: "Escribe las páginas con números enteros." };
  if (book.totalPages !== null && toPage > book.totalPages) return { error: `El libro tiene ${book.totalPages} páginas.` };
  return { entry: { bookId: book.id, fromPage, toPage, finished } };
}
