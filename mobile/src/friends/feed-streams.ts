import type { FeedCursor, FeedEntry, FeedFilter, FeedPage } from "@/lib/feed";

export type Stream = { pages: FeedEntry[][]; next: FeedCursor | null; error: string | null };
export type Streams = Partial<Record<FeedFilter, Stream>>;

export const freshStream = (page: FeedPage, error: string | null = null): Stream => ({ pages: [page.items], next: page.next, error });

/** Whether `a` comes after `b` in the feed (newest first by day, time and id). */
const after = (a: FeedCursor, b: FeedCursor) => (a.day !== b.day ? a.day < b.day : a.at !== b.at ? a.at < b.at : a.id < b.id);

/**
 * A new first page arrived (the saved copy was replaced, the tab was opened again). The pages loaded after it stay, minus
 * what the new page already has; if it does not reach them anymore there would be a hole, so the feed starts over. "Fotos"
 * keeps its pages with fresh reactions while it is on screen, and is read again the next time otherwise.
 */
export function mergeFirstPage(streams: Streams, page: FeedPage, error: string | null, shown: FeedFilter): Streams {
  const ids = new Map(page.items.map((e) => [e.id, e]));
  const { all, photos } = streams;
  const last = page.items.at(-1);
  const joins = all && all.pages.length > 1 && page.next && last && all.pages.some((p) => p.some((e) => ids.has(e.id)));
  return {
    all: joins ? { pages: [page.items, ...all.pages.map((p) => p.filter((e) => !ids.has(e.id) && after(e.cursor, last.cursor))).filter((p) => p.length)], next: all.next, error } : freshStream(page, error),
    ...(photos && shown === "photos" ? { photos: { ...photos, pages: photos.pages.map((p) => p.map((e) => (ids.has(e.id) ? { ...e, reactions: ids.get(e.id)!.reactions } : e))) } } : {}),
  };
}

/** The answer to "read the page after `cursor`". Ignored when the stream has moved on meanwhile. */
export function addPage(streams: Streams, filter: FeedFilter, cursor: FeedCursor | null, r: { page: FeedPage } | { error: string }): Streams {
  const prev = streams[filter] ?? { pages: [], next: null, error: null };
  if (prev.next?.id !== cursor?.id) return streams;
  if ("error" in r) return { ...streams, [filter]: { ...prev, error: r.error } };
  return { ...streams, [filter]: { pages: [...prev.pages, r.page.items], next: r.page.next, error: null } };
}
