import type { HabitColor } from "@/domain/habit-colors";

/** A goal as its row shows it (`GoalCard`, web and app). */
export type GoalView = {
  id: string;
  title: string;
  kind: "weekly" | "total";
  current: number;
  target: number;
  status: "in_progress" | "done" | "overdue";
  /** Identity color of the goal's habit. */
  color: HabitColor;
  /** Short text under the title for total goals ("37 de 100 · faltan 63 · hasta el 30 jun 2027"). */
  detail?: string;
  /** Right-hand label for weekly goals ("1 de 4"). */
  progressLabel?: string;
};
