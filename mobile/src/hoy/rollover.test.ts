import { overlayToday } from "./outbox";
import { rollover } from "./rollover";
import type { HoySnapshot, Op } from "./types";

jest.mock("./store", () => ({ readSnapshot: jest.fn() }));

const ZONE = "America/Santiago"; // UTC-3 in December

function snap(): HoySnapshot {
  return {
    userId: "u",
    savedAt: "2026-12-18T15:00:00.000Z",
    today: "2026-12-18",
    timeZone: ZONE,
    habits: [{ id: "h1", name: "Caminar", icon: "target", visibility: "private", requires_photo: false, frequency_type: "daily", target_per_week: null }],
    items: [{ id: "i1", habit_id: "h1", label: "Paso", position: 0, requires_photo: false }],
    itemChecks: [{ item_id: "i1", local_date: "2026-12-18", created_at: "2026-12-18T14:00:00.000Z" }],
    todayCheckins: [{ id: "c1", habit_id: "h1" }],
    checkins: [{ habit_id: "h1", local_date: "2026-12-17" }, { habit_id: "h1", local_date: "2026-12-18" }],
    logs: { h1: [{ kind: "time", minutes: 10, topic: null }] },
    quantity: { h1: [{ id: "q", amount: 1, at: "2026-12-18T14:00:00.000Z" }] },
    freezes: null,
  };
}

describe("rollover", () => {
  it("keeps the same object until local midnight", () => {
    const s = snap();
    expect(rollover(s, new Date("2026-12-19T02:59:00.000Z"))).toBe(s);
  });

  it("after local midnight the habits and history stay and the day is empty", () => {
    const s = snap();
    const next = rollover(s, new Date("2026-12-19T03:01:00.000Z"));
    expect(next.today).toBe("2026-12-19");
    expect(next.habits).toEqual(s.habits);
    expect(next.items).toEqual(s.items);
    expect(next.checkins).toEqual(s.checkins);
    expect([next.itemChecks, next.todayCheckins, next.logs, next.quantity]).toEqual([[], [], {}, {}]);
    const [row] = overlayToday(next, []).rows;
    expect(row.done).toBe(false);
    expect(row.streak).toBe(2);
  });

  it("a clock running behind does not move the day back", () => {
    const s = snap();
    expect(rollover(s, new Date("2026-12-10T12:00:00.000Z"))).toBe(s);
  });

  it("a check of yesterday still queued counts in the streak, not as done today", () => {
    const s = { ...snap(), todayCheckins: [], checkins: [{ habit_id: "h1", local_date: "2026-12-17" }] };
    const op: Op = { kind: "check", habitId: "h1", day: "2026-12-18", zone: ZONE, op: "check" };
    const [row] = overlayToday(rollover(s, new Date("2026-12-19T03:01:00.000Z")), [op]).rows;
    expect(row.done).toBe(false);
    expect(row.streak).toBe(2);
  });
});
