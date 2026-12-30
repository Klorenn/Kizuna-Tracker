import { dropPhoto, enqueue, overlayToday, queuedPhoto } from "./outbox";
import type { HoySnapshot, Op } from "./types";

const TODAY = "2026-12-18";
const ZONE = "America/Santiago";

function check(habitId: string, op: "check" | "undo", day = TODAY): Op {
  return { kind: "check", habitId, day, zone: ZONE, op };
}
function item(itemId: string, op: "check" | "undo", day = TODAY): Op {
  return { kind: "item", habitId: "h2", itemId, day, zone: ZONE, op };
}
function qty(entryId: string, op: "add" | "remove", amount = 1): Op {
  return { kind: "quantity", entryId, habitId: "h3", amount, day: TODAY, zone: ZONE, op };
}

function snap(): HoySnapshot {
  return {
    userId: "user-1",
    savedAt: "2026-12-18T15:00:00.000Z",
    today: TODAY,
    timeZone: ZONE,
    habits: [
      { id: "h1", name: "Caminar", icon: "sneaker-move", visibility: "private", requires_photo: false, frequency_type: "daily", target_per_week: null, log_type: "none" },
      { id: "h2", name: "Rutina", icon: "target", visibility: "private", requires_photo: false, frequency_type: "daily", target_per_week: null, log_type: "none" },
      {
        id: "h3",
        name: "Agua",
        icon: "drop",
        visibility: "private",
        requires_photo: false,
        frequency_type: "daily",
        target_per_week: null,
        log_type: "quantity",
        quantity_unit: "times",
        quantity_label: null,
        quantity_target: 8,
        quantity_step: 1,
        quantity_display: "base",
        glass_ml: null,
      },
    ],
    items: [{ id: "i1", habit_id: "h2", label: "Paso 1", position: 0, requires_photo: false }],
    itemChecks: [],
    todayCheckins: [],
    checkins: [],
    logs: {},
    quantity: {},
    freezes: null,
  };
}

describe("hoy outbox", () => {
  it("a check and its undo for the same habit and day leave the queue empty", () => {
    expect(enqueue(enqueue([], check("h1", "check")), check("h1", "undo"))).toEqual([]);
  });

  it("two checks for the same habit and day leave a single op", () => {
    const ops = enqueue(enqueue([], check("h1", "check")), check("h1", "check"));
    expect(ops).toEqual([check("h1", "check")]);
  });

  it("a step check and its undo cancel, and two checks stay one", () => {
    expect(enqueue(enqueue([], item("i1", "check")), item("i1", "undo"))).toEqual([]);
    expect(enqueue(enqueue([], item("i1", "check")), item("i1", "check"))).toEqual([item("i1", "check")]);
  });

  it("a quantity add keeps its entryId, and removing that pending id leaves no remove", () => {
    const add = qty("entry-1", "add");
    expect(enqueue([], add)).toEqual([add]);
    expect(enqueue([add], qty("entry-1", "remove"))).toEqual([]);
  });

  it("a remove of a sum already in the snapshot stays queued", () => {
    const remove = qty("server-entry", "remove");
    expect(enqueue([], remove)).toEqual([remove]);
  });

  it("overlays a simple check, a step and a quantity add onto today", () => {
    const view = overlayToday(snap(), [check("h1", "check"), item("i1", "check"), qty("entry-1", "add", 1)]);
    expect(view.rows.find((row) => row.id === "h1")?.done).toBe(true);
    expect(view.rows.find((row) => row.id === "h2")?.items[0]?.checked).toBe(true);
    expect(view.rows.find((row) => row.id === "h3")?.quantity?.total).toBe(1);
  });

  it("an op from yesterday is not painted on today", () => {
    const view = overlayToday(snap(), [check("h1", "check", "2026-12-17")]);
    expect(view.rows.find((row) => row.id === "h1")?.done).toBe(false);
  });

  it("a second photo for the same habit and day replaces the first, and paints the habit done", () => {
    const first: Op = { kind: "photo", habitId: "h1", uri: "file:///a.jpg", day: TODAY, zone: ZONE, op: "check" };
    const second: Op = { kind: "photo", habitId: "h1", uri: "file:///b.jpg", day: TODAY, zone: ZONE, op: "check" };
    expect(enqueue([first], second)).toEqual([second]);
    const view = overlayToday(
      {
        ...snap(),
        habits: snap().habits.map((habit) => (habit.id === "h1" ? { ...habit, requires_photo: true } : habit)),
      },
      [second],
    );
    expect(view.rows.find((row) => row.id === "h1")?.done).toBe(true);
  });

  it("dropping a queued photo leaves the other ops and returns the JPEG to delete", () => {
    const photo: Op = { kind: "photo", habitId: "h1", uri: "file:///a.jpg", day: TODAY, zone: ZONE, op: "check" };
    const checkOp = check("h2", "check");
    expect(queuedPhoto([photo, checkOp], "h1", undefined, TODAY)?.uri).toBe("file:///a.jpg");
    expect(dropPhoto([photo, checkOp], "h1", undefined, TODAY)).toEqual({ ops: [checkOp], dropped: photo });
  });

  it("the opposite of an op that already left the phone goes after it, and a third tap cancels that one", () => {
    const sent = { ...check("h1", "check"), tried: true } as Op;
    const undone = enqueue([sent], check("h1", "undo"));
    expect(undone).toEqual([sent, check("h1", "undo")]);
    expect(enqueue(undone, check("h1", "check"))).toEqual([sent]);
    const sum = { ...qty("e", "add"), tried: true } as Op;
    expect(enqueue([sum], qty("e", "remove"))).toEqual([sum, qty("e", "remove")]);
  });
});
