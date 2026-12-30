import type { PickerMedia } from "@/app/(app)/series/media-data";
import { validateWatchInput, type MediaKind } from "@/domain/watch";
import type { WatchInput } from "@/lib/watch-copy";

/** Modes, titles and checks of the watch and title forms. Pure: shared by the web and the native app. */
export type WatchEntryValues = Omit<WatchInput, "finished">;

export type WatchSheetMode =
  /** Hoy: "Guardar" checks the habit in and saves the entry; "Solo marcar" only checks it in. */
  | { kind: "checkin"; habitId: string }
  /** Any day with a check-in: add, edit or delete its entry. Never touches the check-in. */
  | { kind: "edit"; checkinId: string; entry: WatchEntryValues | null };

const toInt = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);
const NOT_WHOLE = "Escribe números enteros.";
const WATCH_LOST_HEAD = "Marcamos el hábito, pero no guardamos lo que viste.";
const WATCH_LOST = `${WATCH_LOST_HEAD} Inténtalo de nuevo.`;

/** The message of a refused check-in: when the habit was marked, it says so first. */
export const watchRefusal = (r: { error: string; checkedIn: boolean }): string =>
  r.checkedIn && r.error !== WATCH_LOST ? `${WATCH_LOST_HEAD} ${r.error}` : r.error;

export function watchTitle(mode: WatchSheetMode): string {
  if (mode.kind === "checkin") return "¿Qué viste hoy?";
  return mode.entry ? "Editar registro" : "Añadir registro";
}

export type WatchFields = { episodes: string; season: string; episodeTo: string; minutes: string; completed: boolean; finished: boolean };

/** Season and episode shown while the person has not typed them: where the title's latest entry left off. */
export function watchSuggestion(item: PickerMedia | null, episodes: string): { season: string; episodeTo: string } {
  const n = toInt(episodes);
  return {
    season: item?.hintSeason != null ? String(item.hintSeason) : "",
    episodeTo: item?.hintEpisodeTo != null && n !== null ? String(item.hintEpisodeTo + n) : "",
  };
}

/** The episode stepper: 1 to 200. */
export const stepEpisodes = (episodes: string, delta: number): string =>
  String(Math.min(200, Math.max(1, (toInt(episodes) ?? 1) + delta)));

export function watchEntry(item: PickerMedia | null, f: WatchFields): { error: string } | { entry: WatchInput } {
  if (!item) return { error: "Elige un título o agrega uno nuevo." };
  const isMovie = item.kind === "movie";
  const episodes = toInt(f.episodes);
  const raw = isMovie
    ? { episodes: null, season: null, episodeTo: null, minutes: f.completed ? null : toInt(f.minutes), completed: f.completed }
    : { episodes, season: toInt(f.season), episodeTo: toInt(f.episodeTo), minutes: toInt(f.minutes), completed: false };
  const numbers = isMovie ? [f.minutes] : [f.season, f.episodeTo, f.minutes];
  if ((!isMovie && episodes === null) || numbers.some((s) => s.trim() !== "" && toInt(s) === null)) return { error: NOT_WHOLE };
  const { id, title, kind, totalSeasons, totalEpisodes, runtimeMin } = item;
  const valid = validateWatchInput(kind, raw, { id, title, kind, totalSeasons, totalEpisodes, runtimeMin, status: "watching", finishedOn: null });
  if (!valid.ok) return { error: valid.error };
  return { entry: { mediaId: id, ...raw, finished: isMovie ? false : f.finished } };
}

type MediaTotals = { totalSeasons: number | null; totalEpisodes: number | null; runtimeMin: number | null };

/** The numbers of the title form for its kind (null when empty), or why they are not valid. */
export function mediaNumbers(kind: MediaKind, f: { seasons: string; episodes: string; runtime: string }): { error: string } | { totals: MediaTotals } {
  const fields = kind === "movie" ? [f.runtime] : [f.seasons, f.episodes];
  if (fields.some((s) => s.trim() !== "" && toInt(s) === null)) return { error: NOT_WHOLE };
  return kind === "movie"
    ? { totals: { totalSeasons: null, totalEpisodes: null, runtimeMin: toInt(f.runtime) } }
    : { totals: { totalSeasons: toInt(f.seasons), totalEpisodes: toInt(f.episodes), runtimeMin: null } };
}
