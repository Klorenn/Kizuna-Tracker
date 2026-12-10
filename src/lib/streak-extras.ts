import type { SupabaseClient } from "@supabase/supabase-js";
import { parseStreakExtras, type StreakExtras } from "@/domain/streak-freeze";
import type { Database } from "@/lib/supabase/database.types";

/** `habit_streak_extras` takes at most this many ids per call. */
const CHUNK = 500;

/**
 * The owner's frozen days and weekday history of these habits, as far as the caller may see them
 * (owner, or a friend for non-private habits: the same rule as their check-ins), so a friend counts
 * the owner's streak. One call per 500 ids. Never throws: a failed read is empty extras (the plain
 * streak, never a failed screen).
 */
export async function loadStreakExtras(
  supabase: Pick<SupabaseClient<Database>, "rpc">,
  habitIds: string[],
): Promise<StreakExtras> {
  const out: StreakExtras = { frozen: new Map(), schedules: new Map() };
  const ids = [...new Set(habitIds)];
  for (let i = 0; i < ids.length; i += CHUNK) {
    try {
      const { data, error } = await supabase.rpc("habit_streak_extras", { p_habit_ids: ids.slice(i, i + CHUNK) });
      if (error) continue;
      const part = parseStreakExtras(data);
      for (const [k, v] of part.frozen) out.frozen.set(k, v);
      for (const [k, v] of part.schedules) out.schedules.set(k, v);
    } catch {
      // decoration: the plain streak
    }
  }
  return out;
}
