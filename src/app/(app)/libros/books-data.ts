import type { SupabaseClient } from "@supabase/supabase-js";
import { bookProgress, pagesRead } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { fetchAll } from "@/lib/paginate";
import { readRows } from "@/lib/read";
import type { Database } from "@/lib/supabase/database.types";

export type BookView = {
  id: string;
  title: string;
  author: string | null;
  totalPages: number | null;
  status: "reading" | "finished";
  finishedOn: LocalDate | null;
  /** last page reached (0 when never read) */
  currentPage: number;
  readings: number;
  pages: number;
};

/** Every book with its progress, newest first. Throws when a read fails. */
export async function loadBookViews(supabase: SupabaseClient<Database>, userId: string): Promise<BookView[]> {
  const [books, entries] = await Promise.all([
    supabase
      .from("books")
      .select("id,title,author,total_pages,status,finished_on,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(500),
    // one reading per check-in: a few thousand rows over years, read page by page
    fetchAll((from, to) =>
      supabase
        .from("reading_entries")
        .select("id,book_id,local_date,from_page,to_page")
        .eq("user_id", userId)
        .order("local_date")
        .order("id")
        .range(from, to),
    ),
  ]);

  const progressByBook = new Map<string, { pages: number; readings: number; latestDate: string; currentPage: number }>();
  for (const entry of entries) {
    const progress = progressByBook.get(entry.book_id);
    if (progress) {
      progress.pages += pagesRead({ fromPage: entry.from_page, toPage: entry.to_page });
      progress.readings += 1;
      if (entry.local_date > progress.latestDate || (entry.local_date === progress.latestDate && entry.to_page > progress.currentPage)) {
        progress.latestDate = entry.local_date;
        progress.currentPage = entry.to_page;
      }
    } else {
      progressByBook.set(entry.book_id, {
        pages: pagesRead({ fromPage: entry.from_page, toPage: entry.to_page }),
        readings: 1,
        latestDate: entry.local_date,
        currentPage: entry.to_page,
      });
    }
  }
  return readRows(books).map((b) => {
    const progress = progressByBook.get(b.id);
    return {
      id: b.id,
      title: b.title,
      author: b.author,
      totalPages: b.total_pages,
      status: b.status === "finished" ? "finished" : "reading",
      finishedOn: b.finished_on,
      currentPage: progress?.currentPage ?? 0,
      readings: progress?.readings ?? 0,
      pages: progress?.pages ?? 0,
    };
  });
}

/** The percentage of `bookProgress` ("página 40 de 412 · 10 %"), so the bar and the text never disagree. */
export function progressPercent(page: number, total: number): number {
  const match = /(\d+) %/.exec(bookProgress(page, total) ?? "");
  return match ? Number(match[1]) : 0;
}

/** The open ones as listed, and the finished ones with the last finished first (books and titles). */
export function splitByStatus<T extends { status: string; finishedOn: LocalDate | null }>(items: T[]): { open: T[]; finished: T[] } {
  return {
    open: items.filter((b) => b.status !== "finished"),
    finished: items
      .filter((b) => b.status === "finished")
      .sort((a, b) => ((a.finishedOn ?? "") > (b.finishedOn ?? "") ? -1 : 1)),
  };
}
