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

/** `tried`: the op left the phone at least once, so the server may already have it. The opposite is queued after it, never fused with it. */
type Sent = { tried?: true; /** when it was tapped (ISO), for the times shown until the server answers */ at?: string };

export type CheckOp = Sent & { kind: "check"; habitId: string; day: string; zone: string; op: "check" | "undo" };
export type ItemOp = Sent & { kind: "item"; habitId: string; itemId: string; day: string; zone: string; op: "check" | "undo" };
export type QuantityOp = Sent & {
  kind: "quantity";
  entryId: string;
  habitId: string;
  amount: number;
  day: string;
  zone: string;
  op: "add" | "remove";
};
/** A proof photo waiting on this phone. `uri` is a local JPEG; `itemId` is set when the step asks for the photo. */
export type PhotoOp = Sent & {
  kind: "photo";
  habitId: string;
  itemId?: string;
  uri: string;
  day: string;
  zone: string;
  op: "check";
};
export type Op = CheckOp | ItemOp | QuantityOp | PhotoOp;

/** A change the phone could not save: which habit and why. It stays on Hoy until the person dismisses it. */
export type Refusal = { id: string; habitId: string; name: string; reason: string; at: string };

export type HoyOutbox = { userId: string; ops: Op[] };
