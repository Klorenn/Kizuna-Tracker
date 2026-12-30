import { loadBookViews, type BookView } from "@/app/(app)/libros/books-data";
import { loadPickerMediaOrNull, type PickerMedia } from "@/app/(app)/series/media-data";
import { loadMediaViews, type MediaView } from "@/app/(app)/series/media-views-data";
import type { CardioRowEntry } from "@/components/logs/cardio-fields";
import type { WatchEntryValues } from "@/components/logs/watch-form";
import { CARDIO_KINDS, type CardioKind } from "@/domain/cardio";
import { localDate } from "@/domain/dates";
import type { CardioInput } from "@/lib/cardio-copy";
import { logDateParam } from "@/lib/log-date";
import { read, readRows } from "@/lib/read";
import { loadPickerBooksOrNull, type PickerBook } from "@/lib/reading-books";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";

/** One day of one own habit (`fecha` missing, malformed or future: today in the profile's zone). Every loader returns null when there is no such habit. */
export type DayLog = { habitId: string; name: string; preset: string | null; date: string; today: string; /** the profile zone, for what is queued on this day */ zone: string; checkinId: string | null };

async function loadDay(client: Client, userId: string, habitId: string, fecha: string | undefined) {
  const [me, habitRes] = await Promise.all([
    loadMe(client, userId),
    client.from("habits").select("id,name,preset,log_type,archived_at").eq("id", habitId).eq("user_id", userId).maybeSingle(),
  ]);
  const habit = read(habitRes);
  if (!habit) return null;
  const today = localDate(new Date(), me.timezone);
  const date = logDateParam(fecha, today);
  // rejected check-ins keep their logs too: the log is your data
  const checkin = read(await client.from("checkins").select("id").eq("habit_id", habitId).eq("user_id", userId).eq("local_date", date).maybeSingle());
  const day: DayLog = { habitId, name: habit.name, preset: habit.preset, date, today, zone: me.timezone, checkinId: checkin?.id ?? null };
  return { day, logType: habit.log_type, archived: habit.archived_at !== null };
}

export type TimeDay = DayLog & { entry: { minutes: number; topic: string | null } | null };
export async function loadTimeDay(client: Client, userId: string, habitId: string, fecha?: string): Promise<TimeDay | null> {
  const found = await loadDay(client, userId, habitId, fecha);
  if (!found || found.logType !== "time" || found.archived) return null;
  const { day } = found;
  const entry = day.checkinId ? read(await client.from("time_entries").select("minutes,topic").eq("checkin_id", day.checkinId).maybeSingle()) : null;
  return { ...day, entry };
}

/** `tracks`: the habit still has this log type; without it only what was logged before shows, to fix or delete. */
export type ReadingDay = DayLog & { tracks: boolean; entry: { bookId: string; fromPage: number; toPage: number } | null; books: PickerBook[] };
export async function loadReadingDay(client: Client, userId: string, habitId: string, fecha?: string): Promise<ReadingDay | null> {
  const found = await loadDay(client, userId, habitId, fecha);
  if (!found) return null;
  const { day } = found;
  const e = day.checkinId ? read(await client.from("reading_entries").select("book_id,from_page,to_page").eq("checkin_id", day.checkinId).maybeSingle()) : null;
  const tracks = found.logType === "reading";
  const books = tracks || e ? await loadPickerBooksOrNull(client, userId, e?.book_id) : [];
  if (!books) throw new Error("read failed: books");
  return { ...day, tracks, entry: e ? { bookId: e.book_id, fromPage: e.from_page, toPage: e.to_page } : null, books };
}

export type CardioDay = DayLog & { tracks: boolean; entries: CardioRowEntry[] };
export async function loadCardioDay(client: Client, userId: string, habitId: string, fecha?: string): Promise<CardioDay | null> {
  const found = await loadDay(client, userId, habitId, fecha);
  if (!found) return null;
  const { day } = found;
  const rows = readRows(
    await client.from("cardio_entries").select("id,kind,distance_m,duration_s,effort,note").eq("habit_id", habitId).eq("local_date", day.date).order("created_at", { ascending: true }).limit(10),
  );
  const entries = rows.flatMap((r) =>
    CARDIO_KINDS.includes(r.kind as CardioKind) ? [{ id: r.id, kind: r.kind as CardioKind, distanceM: r.distance_m, durationS: r.duration_s, effort: r.effort, note: r.note }] : [],
  );
  return { ...day, tracks: found.logType === "cardio", entries };
}

export type WatchDay = DayLog & { tracks: boolean; entry: WatchEntryValues | null; media: PickerMedia[] };
export async function loadWatchDay(client: Client, userId: string, habitId: string, fecha?: string): Promise<WatchDay | null> {
  const found = await loadDay(client, userId, habitId, fecha);
  if (!found) return null;
  const { day } = found;
  const e = day.checkinId ? read(await client.from("watch_entries").select("media_id,episodes,season,episode_to,minutes,completed").eq("checkin_id", day.checkinId).maybeSingle()) : null;
  const tracks = found.logType === "watch";
  const media = tracks || e ? await loadPickerMediaOrNull(client, userId, e?.media_id) : [];
  if (!media) throw new Error("read failed: media");
  const entry = e ? { mediaId: e.media_id, episodes: e.episodes, season: e.season, episodeTo: e.episode_to, minutes: e.minutes, completed: e.completed } : null;
  return { ...day, tracks, entry, media };
}

/** The lists of the log forms, kept on the phone so today's form opens with no network. */
export async function loadBookPicker(client: Client, userId: string): Promise<{ books: PickerBook[] }> {
  const books = await loadPickerBooksOrNull(client, userId);
  if (!books) throw new Error("read failed: books");
  return { books };
}
export async function loadMediaPicker(client: Client, userId: string): Promise<{ media: PickerMedia[] }> {
  const media = await loadPickerMediaOrNull(client, userId);
  if (!media) throw new Error("read failed: media");
  return { media };
}

/** The latest outing of each habit, for "Repetir el último". */
export async function loadLastOutings(client: Client, userId: string): Promise<Record<string, CardioInput>> {
  const rows = readRows(
    await client.from("cardio_entries").select("habit_id,kind,distance_m,duration_s,effort,note").eq("user_id", userId).order("created_at", { ascending: false }).limit(100),
  );
  const last: Record<string, CardioInput> = {};
  for (const r of rows)
    if (!last[r.habit_id] && CARDIO_KINDS.includes(r.kind as CardioKind)) last[r.habit_id] = { kind: r.kind as CardioKind, distanceM: r.distance_m, durationS: r.duration_s, effort: r.effort, note: r.note };
  return last;
}

/** What the camera screen needs: a photo habit, or one of its steps (`paso`). Null: nothing here asks for a photo. */
export type PhotoTarget = { habitId: string; itemId: string | null; name: string; preset: string | null; logType: string; timeZone: string };
export async function loadPhotoTarget(client: Client, userId: string, habitId: string, paso?: string): Promise<PhotoTarget | null> {
  const [me, habitRes] = await Promise.all([
    loadMe(client, userId),
    client.from("habits").select("name,preset,requires_photo,log_type").eq("id", habitId).eq("user_id", userId).is("archived_at", null).maybeSingle(),
  ]);
  const habit = read(habitRes);
  if (!habit) return null;
  if (paso && !read(await client.from("habit_items").select("id").eq("id", paso).eq("habit_id", habitId).is("archived_at", null).maybeSingle())) return null;
  if (!paso && !habit.requires_photo) return null;
  return { habitId, itemId: paso ?? null, name: habit.name, preset: habit.preset, logType: habit.log_type, timeZone: me.timezone };
}

const today = async (client: Client, userId: string) => localDate(new Date(), (await loadMe(client, userId)).timezone);

export async function loadBooks(client: Client, userId: string): Promise<{ books: BookView[]; today: string }> {
  const [books, day] = await Promise.all([loadBookViews(client, userId), today(client, userId)]);
  return { books, today: day };
}

export async function loadMedia(client: Client, userId: string): Promise<{ media: MediaView[]; today: string }> {
  const [media, day] = await Promise.all([loadMediaViews(client, userId), today(client, userId)]);
  return { media, today: day };
}
