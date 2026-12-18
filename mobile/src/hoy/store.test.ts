import { clearHoy, readOutbox, readSnapshot, writeOutbox, writeSnapshot } from "./store";
import type { HoySnapshot } from "./types";

type Mem = Map<string, string>;
jest.mock("react-native-mmkv", () => {
  const mem: Mem = new Map();
  (globalThis as { __hoyMem?: Mem }).__hoyMem = mem;
  return {
    createMMKV: () => ({
      getString: (k: string) => mem.get(k),
      set: (k: string, v: string) => void mem.set(k, v),
      remove: (k: string) => mem.delete(k),
    }),
  };
});

const memory = () => (globalThis as unknown as { __hoyMem: Mem }).__hoyMem;
const USER = "user-1";

function snap(userId = USER): HoySnapshot {
  return {
    userId,
    savedAt: "2026-12-18T15:00:00.000Z",
    today: "2026-12-18",
    timeZone: "America/Santiago",
    habits: [
      {
        id: "h1",
        name: "Caminar",
        icon: "sneaker-move",
        visibility: "private",
        requires_photo: false,
        frequency_type: "daily",
        target_per_week: null,
      },
    ],
    items: [],
    itemChecks: [],
    todayCheckins: [],
    checkins: [],
    logs: {},
    quantity: {},
    freezes: {
      allowance: 1,
      used: 0,
      left: 1,
      byHabit: { h1: ["2026-12-10"] },
      schedules: { h1: [{ from: "2026-12-01", weekdays: [1, 3, 5] }] },
    },
  };
}

describe("hoy store", () => {
  afterEach(() => {
    clearHoy();
    memory().clear();
  });

  it("round-trips a snapshot, with freezes stored as plain objects", () => {
    const saved = snap();
    writeSnapshot(saved);
    const read = readSnapshot(USER);
    expect(read).toEqual(saved);
    expect(read?.freezes?.byHabit).not.toBeInstanceOf(Map);
    expect(read?.freezes?.schedules).not.toBeInstanceOf(Map);
    expect(read?.freezes?.byHabit).toEqual({ h1: ["2026-12-10"] });
  });

  it("broken JSON is null", () => {
    writeSnapshot(snap());
    const key = [...memory().keys()][0];
    expect(key).toBeTruthy();
    memory().set(key, "{");
    expect(readSnapshot(USER)).toBeNull();
  });

  it("a snapshot for another user is null", () => {
    writeSnapshot(snap());
    expect(readSnapshot("someone-else")).toBeNull();
    expect(readSnapshot(USER)?.userId).toBe(USER);
  });

  it("clearHoy drops the snapshot and the outbox", () => {
    writeSnapshot(snap());
    writeOutbox({ userId: USER, ops: [{ kind: "check", habitId: "h1", day: "2026-12-18", zone: "America/Santiago", op: "check" }] });
    expect(readOutbox(USER)?.ops).toHaveLength(1);
    clearHoy();
    expect(readSnapshot(USER)).toBeNull();
    expect(readOutbox(USER)).toBeNull();
  });
});
