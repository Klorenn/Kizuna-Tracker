import type { TodayLog } from "@/domain/logs";
import type { CheckinInput, HabitInput, ItemCheckInput, ItemInput } from "@/domain/today";
import type { Schedule } from "@/domain/weekdays";

/**
 * The phone's copy of Hoy (MMKV `hoy`). `freezes.byHabit` and `schedules` are plain objects:
 * JSON has no Map. No group chips and no books: those stay on the web.
 */
export type HoyFreezes = {
  allowance: number;
  used: number;
  left: number;
  byHabit: Record<string, string[]>;
  schedules: Record<string, Schedule>;
};

export type HoySnapshot = {
  userId: string;
  savedAt: string;
  today: string;
  timeZone: string;
  habits: HabitInput[];
  items: ItemInput[];
  itemChecks: ItemCheckInput[];
  todayCheckins: { id: string; habit_id: string }[];
  checkins: CheckinInput[];
  logs: Record<string, TodayLog[]>;
  quantity: Record<string, { id: string; amount: number; at: string }[]>;
  freezes: HoyFreezes | null;
};

export type CheckOp = { kind: "check"; habitId: string; day: string; zone: string; op: "check" | "undo" };
export type ItemOp = { kind: "item"; habitId: string; itemId: string; day: string; zone: string; op: "check" | "undo" };
export type QuantityOp = {
  kind: "quantity";
  entryId: string;
  habitId: string;
  amount: number;
  day: string;
  zone: string;
  op: "add" | "remove";
};
export type Op = CheckOp | ItemOp | QuantityOp;

export type HoyOutbox = { userId: string; ops: Op[] };
