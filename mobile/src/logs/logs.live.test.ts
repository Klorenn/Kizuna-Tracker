import { localDate } from "@/domain/dates";
import type { Client } from "../data/use-saved";
import { liveClient, liveIt } from "../testing/live";
import { loadBooks, loadCardioDay, loadMedia, loadPhotoTarget, loadReadingDay, loadTimeDay, loadWatchDay } from "./data";

const plain = (v: unknown) => expect(JSON.parse(JSON.stringify(v))).toEqual(v);

/** Every loader against rows made for this test and removed after it. */
describe("log loaders (local stack)", () => {
  let client: Client;
  let userId: string;
  const habits: string[] = [];
  const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (r.error || r.data === null) throw new Error(r.error?.message ?? "no data");
    return r.data as NonNullable<T>;
  };
  const habit = async (log_type: string, more: Record<string, unknown> = {}) => {
    const row = must(await client.from("habits").insert({ user_id: userId, name: `live ${log_type}`, icon: "book", frequency_type: "daily", log_type, ...more } as never).select("id").single());
    habits.push(row.id);
    return row.id;
  };
  const checkin = async (id: string) => must(await client.rpc("create_checkin", { p_habit_id: id }))[0].checkin_id;

  beforeAll(async () => {
    if (process.env.LIVE) ({ client, userId } = await liveClient());
  });
  afterAll(async () => {
    if (!habits.length) return;
    // a habit with check-ins cannot be deleted, so those go first
    expect((await client.from("checkins").delete().in("habit_id", habits)).error).toBeNull();
    expect((await client.from("habits").delete().in("id", habits)).error).toBeNull();
  });

  liveIt("time: today without a check-in, then its entry", async () => {
    const id = await habit("time");
    expect(await loadTimeDay(client, userId, id)).toMatchObject({ checkinId: null, entry: null });
    must(await client.rpc("add_time", { p_habit_id: id, p_minutes: 45, p_topic: "Álgebra" }));
    const day = await loadTimeDay(client, userId, id);
    expect(day).toMatchObject({ entry: { minutes: 45, topic: "Álgebra" }, date: day!.today });
    plain(day);
    expect(await loadReadingDay(client, userId, id)).toMatchObject({ tracks: false, entry: null, books: [] });
    expect(await loadTimeDay(client, userId, id, "2020-01-01")).toMatchObject({ date: "2020-01-01", checkinId: null });
    expect(await loadTimeDay(client, userId, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  liveIt("reading, and the list of books", async () => {
    const id = await habit("reading");
    const book = must(await client.from("books").insert({ user_id: userId, title: "Dune live", total_pages: 400 }).select("id").single()).id;
    try {
      must(await client.rpc("save_reading_entry", { p_checkin_id: await checkin(id), p_book_id: book, p_from_page: 10, p_to_page: 40, p_finished: false }));
      const day = await loadReadingDay(client, userId, id);
      expect(day).toMatchObject({ tracks: true, entry: { bookId: book, fromPage: 10, toPage: 40 } });
      expect(day!.books[0]).toMatchObject({ id: book, nextFrom: 40 });
      plain(day);
      const list = await loadBooks(client, userId);
      expect(list.books.find((b) => b.id === book)).toMatchObject({ currentPage: 40, pages: 30, readings: 1, status: "reading" });
      plain(list);
    } finally {
      await client.from("books").delete().eq("id", book);
    }
  });

  liveIt("distance", async () => {
    const id = await habit("cardio");
    const c = await checkin(id);
    must(await client.rpc("add_cardio_entry", { p_checkin_id: c, p_kind: "run", p_distance_m: 5200, p_duration_s: 1780, p_effort: 3, p_note: "Parque" }));
    const day = await loadCardioDay(client, userId, id);
    expect(day).toMatchObject({ tracks: true, checkinId: c, entries: [{ kind: "run", distanceM: 5200, durationS: 1780, effort: 3, note: "Parque" }] });
    plain(day);
  });

  liveIt("watched, and the list of titles", async () => {
    const id = await habit("watch");
    const media = must(await client.from("media_items").insert({ user_id: userId, title: "Dark live", kind: "series", total_episodes: 26 }).select("id").single()).id;
    try {
      must(await client.rpc("save_watch_entry", { p_checkin_id: await checkin(id), p_media_id: media, p_episodes: 2, p_season: 1, p_episode_to: 2, p_minutes: 90, p_completed: false, p_finished: false }));
      const day = await loadWatchDay(client, userId, id);
      expect(day).toMatchObject({ tracks: true, entry: { mediaId: media, episodes: 2, season: 1, episodeTo: 2, minutes: 90 } });
      expect(day!.media[0]).toMatchObject({ id: media, hintSeason: 1, hintEpisodeTo: 2 });
      plain(day);
      const list = await loadMedia(client, userId);
      expect(list.media.find((m) => m.id === media)).toMatchObject({ summary: "2 de 26 episodios · T1 E2", records: 1, minutes: 90 });
      plain(list);
    } finally {
      await client.from("media_items").delete().eq("id", media);
    }
  });

  liveIt("the photo screen opens only for a habit or step that is there", async () => {
    const photo = await habit("none", { requires_photo: true });
    const target = await loadPhotoTarget(client, userId, photo);
    expect(target).toMatchObject({ habitId: photo, itemId: null, logType: "none" });
    expect(localDate(new Date(), target!.timeZone)).toMatch(/^\d{4}-/);
    plain(target);
    expect(await loadPhotoTarget(client, userId, await habit("none"))).toBeNull();
  });
});
