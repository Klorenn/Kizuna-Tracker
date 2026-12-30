import type { FeedEntry } from "@/lib/feed";
import { addPage, freshStream, mergeFirstPage, type Streams } from "./feed-streams";

const entry = (n: number, reactions: unknown = "old") => ({ id: `e${n}`, cursor: { day: "2026-12-01", at: `2026-12-01T10:00:${n}+00:00`, id: `e${n}` }, reactions }) as unknown as FeedEntry;
const page = (from: number, to: number, more = true, reactions?: unknown) => {
  const items = Array.from({ length: from - to + 1 }, (_, i) => entry(from - i, reactions));
  return { items, next: more ? items[items.length - 1].cursor : null };
};
const ids = (s: Streams, f: "all" | "photos" = "all") => s[f]!.pages.flat().map((e) => Number(e.id.slice(1)));

describe("feed pages", () => {
  const two = addPage({ all: freshStream(page(39, 30)) }, "all", page(39, 30).next, { page: page(29, 20) });

  it("a new first page keeps the loaded ones, without repeats or holes", () => {
    const merged = mergeFirstPage(two, page(42, 33), null, "all");
    expect(ids(merged)).toEqual(Array.from({ length: 23 }, (_, i) => 42 - i));
    expect(merged.all!.next).toEqual(page(29, 20).next);
  });
  it("starts over when the new page does not reach the loaded ones", () => {
    expect(ids(mergeFirstPage(two, page(80, 71), null, "all"))).toEqual(ids({ all: freshStream(page(80, 71)) }));
  });
  it("Fotos gets the new reactions while on screen, and is read again otherwise", () => {
    const s = { ...two, photos: freshStream(page(35, 34)) };
    expect(mergeFirstPage(s, page(39, 30, true, "new"), null, "photos").photos!.pages[0][0].reactions).toBe("new");
    expect(mergeFirstPage(s, page(39, 30), null, "all").photos).toBeUndefined();
  });
  it("ignores an answer to a page the stream already left behind, and keeps the pages on an error", () => {
    expect(addPage(two, "all", page(39, 30).next, { page: page(29, 20) })).toBe(two);
    const failed = addPage(two, "all", page(29, 20).next, { error: "x" });
    expect(failed.all).toEqual({ ...two.all, error: "x" });
  });
});
