import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDuration } from "@/domain/time";
import { entryMinutes, episodeLabel, seriesProgress, type MediaItem, type WatchEntry } from "@/domain/watch";
import { fetchAll } from "@/lib/paginate";
import { readRows } from "@/lib/read";
import type { Database } from "@/lib/supabase/database.types";

export type MediaView = MediaItem & {
  /** "3 de 26 episodios · T1 E3", "2 h 35 min" */
  summary: string;
  records: number;
  episodes: number;
  minutes: number;
};

/** Every title with its progress, newest first. Throws when a read fails. */
export async function loadMediaViews(supabase: SupabaseClient<Database>, userId: string): Promise<MediaView[]> {
  const [media, rows] = await Promise.all([
    supabase
      .from("media_items")
      .select("id,title,kind,total_seasons,total_episodes,runtime_min,status,finished_on,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(500),
    // one entry per check-in: a few thousand rows over years, read page by page
    fetchAll((from, to) =>
      supabase
        .from("watch_entries")
        .select("id,media_id,local_date,episodes,season,episode_to,minutes,completed")
        .eq("user_id", userId)
        .order("local_date")
        .order("id")
        .range(from, to),
    ),
  ]);

  const items: MediaItem[] = readRows(media).map((m) => ({
    id: m.id,
    title: m.title,
    kind: m.kind === "movie" ? "movie" : "series",
    totalSeasons: m.total_seasons,
    totalEpisodes: m.total_episodes,
    runtimeMin: m.runtime_min,
    status: m.status === "finished" ? "finished" : "watching",
    finishedOn: m.finished_on,
  }));
  const entries: WatchEntry[] = rows.map((e) => ({
    date: e.local_date,
    mediaId: e.media_id,
    episodes: e.episodes,
    season: e.season,
    episodeTo: e.episode_to,
    minutes: e.minutes,
    completed: e.completed,
  }));

  return items.map((m) => {
    const mine = entries.filter((e) => e.mediaId === m.id);
    // the latest entry says where to continue (entries are in date order)
    const last = mine.at(-1);
    const label = last ? episodeLabel(last.season, last.episodeTo) : null;
    const summary =
      m.kind === "movie"
        ? m.runtimeMin
          ? formatDuration(m.runtimeMin)
          : "Película"
        : [seriesProgress(entries, m), label].filter(Boolean).join(" · ");
    return {
      ...m,
      summary,
      records: mine.length,
      episodes: mine.reduce((n, e) => n + (e.episodes ?? 0), 0),
      minutes: mine.reduce((n, e) => n + entryMinutes(e, m), 0),
    };
  });
}
