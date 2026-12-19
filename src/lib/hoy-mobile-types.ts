/** Ops and DTOs for the native Hoy API (`/api/m/hoy`). Shared shape with Expo's outbox. */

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
export type HoyOp = CheckOp | ItemOp | QuantityOp;

export type HoyRowItemDto = { id: string; label: string; requiresPhoto: boolean; checked: boolean };
export type HoyRowQuantityDto = {
  total: number;
  step: number;
  unit: string;
  label: string | null;
  target: number | null;
  entries: { id: string; amount: number; at: string }[];
};
export type HoyRowDto = {
  id: string;
  name: string;
  subtitle: string;
  done: boolean;
  requiresPhoto: boolean;
  logType: string;
  items: HoyRowItemDto[];
  quantity: HoyRowQuantityDto | null;
};

export type HoyFreezesDto = {
  allowance: number;
  used: number;
  left: number;
  byHabit: Record<string, string[]>;
  schedules: Record<string, unknown>;
};

/** Local phone copy: enough to paint Hoy offline and apply the outbox. */
export type HoySnapshotDto = {
  userId: string;
  savedAt: string;
  today: string;
  timeZone: string;
  habits: unknown[];
  items: unknown[];
  itemChecks: unknown[];
  todayCheckins: { id: string; habit_id: string }[];
  checkins: unknown[];
  logs: Record<string, unknown>;
  quantity: Record<string, { id: string; amount: number; at: string }[]>;
  freezes: HoyFreezesDto | null;
  rows: HoyRowDto[];
};
