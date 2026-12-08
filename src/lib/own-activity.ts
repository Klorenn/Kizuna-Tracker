import "server-only";
import type { LocalDate } from "@/domain/types";
import { loadCheckinDates } from "@/lib/checkin-dates";
import { activityGrid } from "@/lib/profile-view";
import { streakWindow } from "@/lib/stats";
import type { createServerClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createServerClient>>;

/** The viewer's own 12-week map, including private habits. A failed read is not an empty grid. */
export async function loadOwnActivity(supabase: Supabase, userId: string, today: LocalDate) {
  try {
    const { data, error } = await supabase
      .from("habits")
      .select("id")
      .eq("user_id", userId)
      .is("archived_at", null)
      .limit(1000);
    if (error) return { ok: false as const };
    const ids = (data ?? []).map((h) => h.id);
    const history = await loadCheckinDates(supabase, ids, streakWindow(today).from);
    if (!history.ok) return { ok: false as const };
    return {
      ok: true as const,
      grid: activityGrid(
        ids.map((id) => ({ dates: history.byHabit.get(id) ?? [] })),
        today,
      ),
    };
  } catch {
    return { ok: false as const };
  }
}
