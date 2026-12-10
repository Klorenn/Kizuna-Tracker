import { checkinExportCsv } from "@/lib/checkin-export";
import { fetchAll } from "@/lib/paginate";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type Db = SupabaseClient<Database>;

/**
 * The signed-in user's completed check-ins as CSV: never photos or anyone else's activity. Reads through
 * the caller's own client (RLS) and also filters by `userId`. Throws when a read fails.
 */
export async function loadCheckinExportCsv(db: Db, userId: string): Promise<string> {
  const [habits, checkins] = await Promise.all([
    fetchAll<{ id: string; name: string }>((from, to) =>
      db.from("habits").select("id,name").eq("user_id", userId).order("id").range(from, to),
    ),
    fetchAll<{ id: string; habit_id: string; local_date: string; created_at: string }>((from, to) =>
      db
        .from("checkins")
        .select("id,habit_id,local_date,created_at")
        .eq("user_id", userId)
        .is("rejected_at", null)
        .order("local_date")
        .order("id")
        .range(from, to),
    ),
  ]);
  const names = new Map(habits.map((habit) => [habit.id, habit.name]));
  return checkinExportCsv(
    checkins.map((item) => ({
      date: item.local_date,
      habit: names.get(item.habit_id) ?? "Hábito eliminado",
      recordedAt: item.created_at,
    })),
  );
}
