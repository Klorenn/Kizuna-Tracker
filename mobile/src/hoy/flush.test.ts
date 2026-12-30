import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { flush } from "./flush";
import { enqueue, overlayToday } from "./outbox";
import { clearHoy, readOutbox, readRefusals, readSnapshot, writeOutbox, writeSnapshot } from "./store";
import type { HoySnapshot, Op, PhotoOp } from "./types";

jest.mock("./photo", () => ({
  sendPhoto: jest.fn(),
  forgetPhoto: jest.fn(async () => {}),
}));

jest.mock("react-native-mmkv", () => {
  const mem = new Map<string, string>();
  return {
    createMMKV: () => ({
      getString: (k: string) => mem.get(k),
      set: (k: string, v: string) => void mem.set(k, v),
      remove: (k: string) => mem.delete(k),
    }),
  };
});

const USER = "user-1";
const TODAY = "2026-12-18";
const ZONE = "UTC";
const NOW = new Date("2026-12-18T10:00:00.000Z");

function check(habitId: string, day = TODAY): Op {
  return { kind: "check", habitId, day, zone: ZONE, op: "check" };
}
function item(day: string): Op {
  return { kind: "item", habitId: "h1", itemId: "i1", day, zone: ZONE, op: "check" };
}
function add(entryId: string, day = TODAY): Op {
  return { kind: "quantity", entryId, habitId: "h3", amount: 1, day, zone: ZONE, op: "add" };
}
function photo(habitId: string, day = TODAY): PhotoOp {
  return { kind: "photo", habitId, uri: `file:///${habitId}.jpg`, day, zone: ZONE, op: "check" };
}

function client(rpc: jest.Mock): SupabaseClient<Database> {
  return { rpc } as unknown as SupabaseClient<Database>;
}

function snap(): HoySnapshot {
  return {
    userId: USER,
    savedAt: "2026-12-18T08:00:00.000Z",
    today: TODAY,
    timeZone: ZONE,
    habits: [],
    items: [],
    itemChecks: [],
    todayCheckins: [],
    checkins: [],
    logs: {},
    quantity: {},
    freezes: null,
  };
}

describe("hoy flush", () => {
  afterEach(() => clearHoy());

  it("a quantity add from an earlier day makes no RPC", async () => {
    const rpc = jest.fn();
    writeOutbox({ userId: USER, ops: [add("e1", "2026-12-17")] });
    await flush(USER, { client: client(rpc), now: new Date("2026-12-18T15:00:00.000Z") });
    expect(rpc).not.toHaveBeenCalled();
    expect(readOutbox(USER)?.ops).toEqual([]);
  });

  it("an item whose day is not today makes no RPC", async () => {
    const rpc = jest.fn();
    writeOutbox({ userId: USER, ops: [item("2026-12-17")] });
    await flush(USER, { client: client(rpc), now: NOW });
    expect(rpc).not.toHaveBeenCalled();
    expect(readOutbox(USER)?.ops).toEqual([]);
  });

  it("a yesterday check at or after local noon makes no RPC", async () => {
    const rpc = jest.fn();
    writeOutbox({ userId: USER, ops: [check("h1", "2026-12-17")] });
    await flush(USER, { client: client(rpc), now: new Date("2026-12-18T12:00:00.000Z") });
    expect(rpc).not.toHaveBeenCalled();
    expect(readOutbox(USER)?.ops).toEqual([]);
  });

  it("a yesterday check before noon calls create_checkin_on once", async () => {
    const rpc = jest.fn(async () => ({ data: [{ checkin_id: "c", created: true }], error: null }));
    writeOutbox({ userId: USER, ops: [check("h1", "2026-12-17")] });
    await flush(USER, { client: client(rpc), now: new Date("2026-12-18T11:00:00.000Z") });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("create_checkin_on", { p_habit_id: "h1", p_date: "2026-12-17" });
  });

  it("two flushes at once send each entryId once", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ids: string[] = [];
    const rpc = jest.fn(async (_name: string, args: { p_entry_id: string }) => {
      ids.push(args.p_entry_id);
      await gate;
      return { data: [{ total: 1, target: 2, done: false }], error: null };
    });
    writeOutbox({ userId: USER, ops: [add("e1"), add("e2")] });
    const deps = { client: client(rpc), now: NOW };
    const first = flush(USER, deps);
    const second = flush(USER, deps);
    try {
      release();
      await Promise.all([first, second]);
      expect(ids).toEqual(["e1", "e2"]);
    } finally {
      release();
    }
  });

  it("when the first RPC throws, that op stays and the next habit is not sent", async () => {
    const seen: string[] = [];
    const rpc = jest.fn(async (_name: string, args: { p_habit_id: string }) => {
      seen.push(args.p_habit_id);
      if (seen.length === 1) throw new Error("network");
      return { data: [{ checkin_id: "c", created: true }], error: null };
    });
    writeOutbox({ userId: USER, ops: [check("h1"), check("h2")] });
    const result = await flush(USER, { client: client(rpc), now: NOW });
    expect(result.finished).toBe(false);
    expect(seen).toEqual(["h1"]);
    expect(readOutbox(USER)?.ops.map((op) => (op.kind === "check" ? op.habitId : ""))).toEqual(["h1", "h2"]);
  });

  it("photo_required drops that op and still sends the next one", async () => {
    const seen: string[] = [];
    const rpc = jest.fn(async (_name: string, args: { p_habit_id: string }) => {
      seen.push(args.p_habit_id);
      if (args.p_habit_id === "h1") return { data: null, error: { message: "photo_required" } };
      return { data: [{ checkin_id: "c", created: false }], error: null };
    });
    writeOutbox({ userId: USER, ops: [check("h1"), check("h2")] });
    await flush(USER, { client: client(rpc), now: NOW });
    expect(seen).toEqual(["h1", "h2"]);
    expect(readOutbox(USER)?.ops).toEqual([]);
  });

  it("ops are sent in the order they were made", async () => {
    const names: string[] = [];
    const rpc = jest.fn(async (name: string) => {
      names.push(name);
      if (name === "check_item") return { data: [{ checkin_item_id: "ci", created: true, day_completed: false }], error: null };
      return { data: [{ checkin_id: "c", created: true }], error: null };
    });
    writeOutbox({ userId: USER, ops: [check("h1"), item(TODAY)] });
    await flush(USER, { client: client(rpc), now: NOW });
    expect(names).toEqual(["create_checkin", "check_item"]);
  });

  it("a flush aborted by the network does not replace the snapshot", async () => {
    const saved = snap();
    writeSnapshot(saved);
    writeOutbox({ userId: USER, ops: [check("h1")] });
    const rpc = jest.fn(async () => {
      throw new Error("network");
    });
    const result = await flush(USER, { client: client(rpc), now: NOW });
    expect(result.finished).toBe(false);
    expect(readSnapshot(USER)).toEqual(saved);
  });

  it("a queued photo is uploaded before the other ops, and a dropped network keeps it", async () => {
    const upload = jest.fn(async () => ({ ok: false as const, error: "No pudimos enviar la foto. Inténtalo de nuevo.", retry: true }));
    const rpc = jest.fn();
    writeOutbox({ userId: USER, ops: [photo("h-photo"), check("h2")] });
    const result = await flush(USER, { client: client(rpc), now: NOW, sendPhoto: upload });
    expect(result.finished).toBe(false);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
    expect(readOutbox(USER)?.ops.map((op) => op.kind)).toEqual(["photo", "check"]);
  });

  it("a photo upload that succeeds drops the photo and then sends the check", async () => {
    const upload = jest.fn(async () => ({ ok: true as const }));
    const rpc = jest.fn(async () => ({ data: [{ checkin_id: "c", created: true }], error: null }));
    writeOutbox({ userId: USER, ops: [photo("h-photo"), check("h2")] });
    await flush(USER, { client: client(rpc), now: NOW, sendPhoto: upload });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("create_checkin", { p_habit_id: "h2" });
    expect(readOutbox(USER)?.ops).toEqual([]);
  });

  const HABIT = { id: "h1", name: "Caminar", icon: "target", visibility: "private", requires_photo: false, frequency_type: "daily", target_per_week: null };

  it("an undo made while the check is on its way is sent after it, not lost", async () => {
    writeSnapshot({ ...snap(), habits: [HABIT] });
    const names: string[] = [];
    const rpc = jest.fn(async (name: string) => {
      names.push(name);
      if (names.length === 1) writeOutbox({ userId: USER, ops: enqueue(readOutbox(USER)!.ops, { ...check("h1"), op: "undo" } as Op) });
      return { data: [{ checkin_id: "c", created: true }], error: null };
    });
    writeOutbox({ userId: USER, ops: [check("h1")] });
    const result = await flush(USER, { client: client(rpc), now: NOW });
    expect(names).toEqual(["create_checkin"]);
    expect(result.finished).toBe(false);
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ habitId: "h1", op: "undo" })]);
  });

  it("a saved check stays done when it leaves the queue, before any new read", async () => {
    writeSnapshot({ ...snap(), habits: [HABIT] });
    writeOutbox({ userId: USER, ops: [check("h1")] });
    await flush(USER, { client: client(jest.fn(async () => ({ data: [{ checkin_id: "c", created: true }], error: null }))), now: NOW });
    expect(overlayToday(readSnapshot(USER)!, readOutbox(USER)!.ops).rows[0].done).toBe(true);
  });

  it("a refusal and an expired day leave a notice with the habit; a network failure does not", async () => {
    writeSnapshot({ ...snap(), habits: [HABIT] });
    writeOutbox({ userId: USER, ops: [check("h1")] });
    await flush(USER, { client: client(jest.fn(async () => { throw new Error("network"); })), now: NOW });
    expect(readRefusals(USER)).toEqual([]);
    await flush(USER, { client: client(jest.fn(async () => ({ data: null, error: { message: "photo_required" } }))), now: NOW });
    expect(readRefusals(USER)).toEqual([expect.objectContaining({ habitId: "h1", name: "Caminar" })]);
    expect(readRefusals(USER)[0].reason).not.toContain("photo_required");
    writeOutbox({ userId: USER, ops: [item("2026-12-17")] });
    await flush(USER, { client: client(jest.fn()), now: NOW });
    expect(readRefusals(USER)[0].reason).toBe("El día terminó antes de poder enviarlo.");
    expect(readRefusals("someone-else")).toEqual([]);
  });

  it("a day already closed in a reto is a refusal: it does not block what comes after", async () => {
    const rpc = jest.fn(async (_n: string, args: { p_habit_id: string }) =>
      args.p_habit_id === "h1" ? { data: null, error: { message: "period_closed" } } : { data: [{ checkin_id: "c", created: true }], error: null },
    );
    writeOutbox({ userId: USER, ops: [check("h1"), check("h2")] });
    expect((await flush(USER, { client: client(rpc), now: NOW })).finished).toBe(true);
    expect(readRefusals(USER)).toHaveLength(1);
  });
});
