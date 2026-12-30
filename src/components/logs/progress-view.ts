import {
  bookProgress,
  nextFromPage,
  type Book,
  type ExerciseRef,
  type ReadingEntry,
  type WorkoutSet,
} from "@/domain/logs";
import { seriesProgress, type MediaItem, type WatchEntry } from "@/domain/watch";

// Pure helpers of the PROGRESO cards of a habit, shared with the Android app.

/** The `n` exercises trained on the most sessions (ties: heavier first), with their best kg. */
export function topExercises(
  sets: WorkoutSet[],
  exercises: ExerciseRef[],
  n: number,
): { id: string; name: string; sessions: number; bestKg: number }[] {
  const names = new Map(exercises.map((e) => [e.id, e.name]));
  const stats = new Map<string, { sessions: Set<string>; bestKg: number }>();
  for (const s of sets) {
    const st = stats.get(s.exerciseId) ?? { sessions: new Set<string>(), bestKg: 0 };
    st.sessions.add(s.sessionId);
    st.bestKg = Math.max(st.bestKg, s.kg);
    stats.set(s.exerciseId, st);
  }
  return [...stats.entries()]
    .map(([id, st]) => ({ id, name: names.get(id) ?? "Ejercicio", sessions: st.sessions.size, bestKg: st.bestKg }))
    .sort((a, b) => b.sessions - a.sessions || b.bestKg - a.bestKg || a.name.localeCompare(b.name, "es"))
    .slice(0, n);
}

/** The book being read: the "leyendo" one with the latest entry, else the newest "leyendo". */
export function currentBook(books: Book[], entries: ReadingEntry[]): Book | null {
  const reading = books.filter((b) => b.status === "reading");
  if (reading.length === 0) return null;
  const last = new Map<string, string>();
  for (const e of entries) if ((last.get(e.bookId) ?? "") < e.date) last.set(e.bookId, e.date);
  return [...reading].sort((a, b) => (last.get(b.id) ?? "").localeCompare(last.get(a.id) ?? ""))[0];
}

/**
 * Where the reader is in the book: the last page of the windowed entries, else `knownPage`
 * (the last entry ever, read separately), else nothing: never "Página 0" for a book that was
 * read before the window.
 */
export function bookPageHint(book: Book, entries: ReadingEntry[], knownPage: number | null): string | null {
  const inWindow = entries.some((e) => e.bookId === book.id);
  const page = inWindow ? nextFromPage(entries, book.id) : knownPage;
  // one format everywhere: "página 40 de 412 · 10 %", "página 40", "412 páginas"
  return bookProgress(page, book.totalPages);
}

/** The series being watched: the one with the latest entry, else the newest "viendo" series. */
export function currentSeries(media: MediaItem[], entries: WatchEntry[]): MediaItem | null {
  const watching = media.filter((m) => m.kind === "series" && m.status === "watching");
  if (watching.length === 0) return null;
  const last = new Map<string, string>();
  for (const e of entries) if ((last.get(e.mediaId) ?? "") < e.date) last.set(e.mediaId, e.date);
  return [...watching].sort((a, b) => (last.get(b.id) ?? "").localeCompare(last.get(a.id) ?? ""))[0];
}

/** "5 de 26 episodios": from the all-time count when the page has it, else from the entries it loaded. */
export function seriesProgressText(series: MediaItem, entries: WatchEntry[], seenEpisodes: number | null | undefined): string {
  if (seenEpisodes == null) return seriesProgress(entries, series);
  const allTime: WatchEntry = {
    date: "",
    mediaId: series.id,
    episodes: seenEpisodes,
    season: null,
    episodeTo: null,
    minutes: null,
    completed: false,
  };
  return seriesProgress([allTime], series);
}
