import { localDate } from "@/domain/dates";
import { read } from "@/lib/read";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";

export type TimerHabit = { id: string; name: string; preset: string | null; minutes: number; /** the local day of `minutes` */ day: string };

/** A `time` habit of this person and what it already has today. Null for someone else's, archived or other habits. */
export async function loadTimerHabit(client: Client, userId: string, id: string): Promise<TimerHabit | null> {
  const [me, habitRes] = await Promise.all([
    loadMe(client, userId),
    client.from("habits").select("id,name,preset").eq("id", id).eq("user_id", userId).eq("log_type", "time").is("archived_at", null).maybeSingle(),
  ]);
  const habit = read(habitRes);
  if (!habit) return null;
  const day = localDate(new Date(), me.timezone);
  const entry = read(await client.from("time_entries").select("minutes").eq("habit_id", id).eq("user_id", userId).eq("local_date", day).maybeSingle());
  return { ...habit, minutes: entry?.minutes ?? 0, day };
}
