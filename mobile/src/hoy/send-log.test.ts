import { addRefusal, clearHoy, readOutbox, readRefusals, writeOutbox, writeSnapshot } from "./store";
import { flush } from "./flush";
import { applyOp, enqueue } from "./outbox";
import type { Client } from "./send";
import type { HoySnapshot, LogEntry, LogOp, Op } from "./types";
import { clearWorkoutDrafts, draftKey, readDraft } from "../workout/draft";
import { offlineDay, QUEUED_CHECKIN } from "../logs/queued-day";

jest.mock("./photo", () => ({ sendPhoto: jest.fn(), forgetPhoto: jest.fn(async () => {}) }));
jest.mock("../lib/supabase", () => ({ supabase: jest.fn() }));

const U = "u1";
const DAY = "2026-12-18";
const NOW = new Date("2026-12-18T10:00:00.000Z");
const log = (id: string, entry: LogEntry, day = DAY): LogOp => ({ kind: "log", id, habitId: "h1", day, zone: "UTC", op: "log", entry });
const check = (op: "check" | "undo" = "check", day = DAY): Op => ({ kind: "check", habitId: "h1", day, zone: "UTC", op });
const run = { kind: "run" as const, distanceM: 5000, durationS: 1800, effort: null, note: null };
const net = { data: null, error: { message: "TypeError: Network request failed", code: "" } };

/** A server with one check-in table and one row of time; `lose` drops the answer of the next write after saving it. */
function server(opts: { checkin?: boolean; minutes?: number } = {}) {
  const db = { checkin: opts.checkin ?? true, minutes: opts.minutes ?? 0, topic: null as string | null, outings: [] as { id: string; kind: string; distance_m: number; duration_s: number }[], lose: false, calls: [] as string[] };
  const answer = (error: unknown = null) => {
    if (db.lose) {
      db.lose = false;
      return net;
    }
    return { data: error ? null : [{ checkin_id: "c1" }], error };
  };
  const rpc = jest.fn(async (name: string, a: Record<string, unknown>) => {
    db.calls.push(name);
    if (name === "create_checkin") db.checkin = true;
    if (name === "set_time_entry") Object.assign(db, { minutes: a.p_minutes, topic: a.p_topic });
    if (name === "add_cardio_entry") db.outings.push({ id: `o${db.outings.length + 1}`, kind: a.p_kind as string, distance_m: a.p_distance_m as number, duration_s: a.p_duration_s as number });
    if (name === "save_workout" && a.p_routine_id) return { data: null, error: { code: "P0001", message: "routine_not_found" } };
    if (name === "save_reading_entry") return { data: null, error: { code: "P0001", message: "book_not_found" } };
    return answer();
  });
  const from = (table: string) => {
    const rows = { data: table === "checkins" ? (db.checkin ? { id: "c1" } : null) : table === "time_entries" ? (db.minutes ? { minutes: db.minutes, topic: db.topic } : null) : db.outings.map((o) => ({ ...o })), error: null };
    const q: Record<string, unknown> = { maybeSingle: async () => rows, then: (ok: (v: unknown) => unknown) => Promise.resolve(rows).then(ok) };
    q.select = q.eq = () => q;
    return q;
  };
  return { db, client: { rpc, from } as unknown as Client };
}
const go = (client: Client, now = NOW) => flush(U, { client, now });
const ops = () => readOutbox(U)?.ops ?? [];

afterEach(() => {
  clearHoy();
  clearWorkoutDrafts();
});

it("time marked offline: the check goes first, then the minutes on top of what the server has", async () => {
  const { db, client } = server({ checkin: false });
  writeOutbox({ userId: U, ops: [check(), log("a", { type: "time-add", minutes: 30, topic: "Álgebra" })] });
  expect(await go(client)).toEqual({ finished: true });
  expect(db.calls).toEqual(["create_checkin", "set_time_entry"]);
  expect(db).toMatchObject({ minutes: 30, topic: "Álgebra" });
});

it("a sum whose answer was lost is not counted twice", async () => {
  const { db, client } = server({ minutes: 20 });
  writeOutbox({ userId: U, ops: [log("a", { type: "time-add", minutes: 30, topic: null })] });
  db.lose = true;
  expect(await go(client)).toEqual({ finished: false });
  expect(await go(client)).toEqual({ finished: true });
  expect(db.minutes).toBe(50);
  writeOutbox({ userId: U, ops: [log("b", { type: "cardio-add", input: run })] });
  db.lose = true;
  await go(client);
  await go(client);
  expect(db.outings).toHaveLength(1);
  // a second equal outing is a new one
  writeOutbox({ userId: U, ops: [log("c", { type: "cardio-add", input: run })] });
  await go(client);
  expect(db.outings).toHaveLength(2);
});

it("sent the next day, it is saved on the day it was written; with no check-in there it says so once", async () => {
  const later = new Date("2026-12-19T15:00:00.000Z");
  const ok = server();
  writeOutbox({ userId: U, ops: [log("a", { type: "time", minutes: 45, topic: null })] });
  await go(ok.client, later);
  expect(ok.db.minutes).toBe(45);
  const none = server({ checkin: false });
  writeOutbox({ userId: U, ops: [check(), log("a", { type: "time-add", minutes: 45, topic: null })] });
  await go(none.client, later);
  expect(ops()).toEqual([]);
  expect(readRefusals(U)).toHaveLength(1);
});

it("a refused log leaves its notice and does not hold the rest", async () => {
  const { db, client } = server();
  addRefusal(U, { id: "x", habitId: "h9", name: "Otro", reason: "r", at: "" });
  writeOutbox({ userId: U, ops: [log("a", { type: "reading", input: { bookId: "b", fromPage: 0, toPage: 9, finished: false }, title: "Dune" }), log("b", { type: "time", minutes: 5, topic: null })] });
  expect(await go(client)).toEqual({ finished: true });
  expect(readRefusals(U)[0].reason).toBe("No encontramos ese libro.");
  expect(db.minutes).toBe(5);
});

it("a workout is saved without a routine that no longer exists; refused, it goes back to its screen", async () => {
  const draft = { dayTypes: ["legs" as const], exercises: [{ exerciseId: "sq", sets: [{ reps: 8, kg: 40 }] }] };
  const entry: LogEntry = { type: "workout", draft, place: { venue: "home", here: null }, routineId: "r1" };
  const ok = server();
  writeOutbox({ userId: U, ops: [log("a", entry)] });
  await go(ok.client);
  expect(ok.db.calls).toEqual(["save_workout", "save_workout"]);
  expect(readRefusals(U)).toEqual([]);
  writeOutbox({ userId: U, ops: [log("a", entry)] });
  await go(server({ checkin: false }).client);
  expect(readDraft(U, draftKey("h1", DAY), "null")?.fields.exercises[0].exerciseId).toBe("sq");
});

describe("the queue", () => {
  const add = (list: Op[], ...more: Op[]) => more.reduce(enqueue, list);
  it("keeps one value per day, piles up sums, and edits an unsent outing in place", () => {
    expect(add([], log("a", { type: "time-add", minutes: 5, topic: null }), log("b", { type: "time-add", minutes: 5, topic: null }))).toHaveLength(2);
    expect(add([], log("a", { type: "time-add", minutes: 5, topic: null }), log("b", { type: "time", minutes: 9, topic: null })).map((o) => (o as LogOp).id)).toEqual(["b"]);
    const longer = { ...run, distanceM: 6000 };
    const edited = add([], log("a", { type: "cardio-add", input: run }), log("b", { type: "cardio", entryId: "a", input: longer, was: run }));
    expect(edited).toMatchObject([{ id: "a", entry: { type: "cardio-add", input: longer } }]);
    expect(add(edited, log("c", { type: "cardio-clear", entryId: "a", was: longer }))).toEqual([]);
  });
  it("undoing the day drops its unsent logs, and only those", () => {
    const other = log("z", { type: "time", minutes: 1, topic: null }, "2026-12-17");
    expect(add([], check(), log("a", { type: "time-add", minutes: 5, topic: null }), other, check("undo"))).toEqual([other]);
  });
  it("Hoy shows the queued log, and today's screen opens from it with no copy", () => {
    const snap: HoySnapshot = {
      userId: U, savedAt: "2026-12-18T08:00:00.000Z", today: new Date().toISOString().slice(0, 10), timeZone: "UTC", items: [], itemChecks: [], todayCheckins: [], checkins: [], logs: {}, quantity: {}, freezes: null,
      habits: [{ id: "h1", name: "Leer", icon: "book", visibility: "private", requires_photo: false, frequency_type: "daily", target_per_week: null, log_type: "reading", preset: "read" }],
    };
    const reading: LogEntry = { type: "reading", input: { bookId: "b", fromPage: 10, toPage: 30, finished: false }, title: "Dune" };
    expect(applyOp(snap, log("a", reading, snap.today)).logs.h1).toEqual([{ kind: "reading", pages: 20, bookTitle: "Dune" }]);
    writeSnapshot(snap);
    writeOutbox({ userId: U, ops: [check("check", snap.today), log("a", reading, snap.today)] });
    expect(offlineDay("lectura", U, "h1", snap.today, { books: [] })).toMatchObject({ checkinId: QUEUED_CHECKIN, entry: { bookId: "b", fromPage: 10, toPage: 30 } });
    // the server has a reading this phone only knows by its summary: no empty form over it
    writeOutbox({ userId: U, ops: [] });
    writeSnapshot({ ...snap, logs: { h1: [{ kind: "reading", pages: 3, bookTitle: "Dune" }] } });
    expect(offlineDay("lectura", U, "h1", snap.today, { books: [] })).toBeUndefined();
  });
});
