import { syncHoy } from "./engine";
import { clearHoy, readSnapshot, writeOutbox } from "./store";
import type { HoySnapshot, Op } from "./types";

jest.mock("./flush", () => ({ flush: jest.fn() }));
jest.mock("./load", () => ({ loadHoy: jest.fn() }));
jest.mock("react-native-mmkv", () => {
  const mem = new Map<string, string>();
  return { createMMKV: () => ({ getString: (k: string) => mem.get(k), set: (k: string, v: string) => void mem.set(k, v), remove: (k: string) => mem.delete(k) }) };
});

const U = "u1";
const fresh: HoySnapshot = { userId: U, savedAt: "2026-12-18T10:00:00.000Z", today: "2026-12-18", timeZone: "UTC", habits: [], items: [], itemChecks: [], todayCheckins: [], checkins: [], logs: {}, quantity: {}, freezes: null };
const op = (habitId: string, tried?: true): Op => ({ kind: "check", habitId, day: "2026-12-18", zone: "UTC", op: "check", ...(tried ? { tried } : {}) });

describe("syncHoy", () => {
  afterEach(() => clearHoy());

  it("sends, then reads and saves Hoy", async () => {
    expect(await syncHoy(U, { flush: async () => ({ finished: true }), load: async () => fresh })).toBe("done");
    expect(readSnapshot(U)).toEqual(fresh);
  });

  it("two calls at once share one pass", async () => {
    const flush = jest.fn(async () => ({ finished: true }));
    const deps = { flush, load: async () => fresh };
    await Promise.all([syncHoy(U, deps), syncHoy(U, deps)]);
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it("a queue stopped by the network stays pending and Hoy is not read", async () => {
    writeOutbox({ userId: U, ops: [op("h1", true)] });
    const load = jest.fn(async () => fresh);
    expect(await syncHoy(U, { flush: async () => ({ finished: false }), load })).toBe("pending");
    expect(load).not.toHaveBeenCalled();
  });

  it("a tap that lands while reading is sent in the same sync", async () => {
    let reads = 0;
    const flush = jest.fn(async () => {
      writeOutbox({ userId: U, ops: [] });
      return { finished: true };
    });
    const load = async () => {
      reads += 1;
      if (reads === 1) writeOutbox({ userId: U, ops: [op("h2")] });
      return fresh;
    };
    expect(await syncHoy(U, { flush, load })).toBe("done");
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it("signing out in the middle writes nothing back", async () => {
    const load = async () => {
      clearHoy();
      return fresh;
    };
    expect(await syncHoy(U, { flush: async () => ({ finished: true }), load })).toBe("failed");
    expect(readSnapshot(U)).toBeNull();
  });
});
