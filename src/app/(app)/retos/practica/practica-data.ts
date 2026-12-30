import { localDate } from "@/domain/dates";
import { practiceReport, practiceStatusLine } from "@/domain/personal-challenge";
import { reader, type Db } from "../strict-data";

export type OpenPractice = { id: string; name: string; line: string };

/** The open practice as its card says it, or null. */
export async function loadOpenPractice(supabase: Db, userId: string, now: Date, strict = false): Promise<OpenPractice | null> {
  const { ok } = reader(strict);
  const { data: open } = ok(
    await supabase
      .from("personal_challenges")
      .select("id,habit_id,target_per_week,weeks,fine_amount,stake_note,starts_on,timezone")
      .eq("user_id", userId)
      .is("cancelled_at", null)
      .maybeSingle(),
  );
  if (!open) return null;
  const [habit, marks] = await Promise.all([
    supabase.from("habits").select("name").eq("id", open.habit_id).maybeSingle(),
    supabase.from("checkins").select("local_date").eq("habit_id", open.habit_id).gte("local_date", open.starts_on),
  ]);
  const report = practiceReport(
    {
      startsOn: open.starts_on,
      weeks: open.weeks,
      frequency: { type: "weekly", target: open.target_per_week ?? 1 },
      fineAmount: open.fine_amount,
    },
    (ok(marks).data ?? []).map((m) => m.local_date),
    localDate(now, open.timezone),
  );
  return { id: open.id, name: ok(habit).data?.name ?? "Hábito", line: practiceStatusLine(report, open.fine_amount, open.stake_note) };
}

/** Práctica: the open one, or the habits it can start with. */
export async function loadPractice(supabase: Db, userId: string, strict = false) {
  const [habits, open] = await Promise.all([
    supabase.from("habits").select("id,name").eq("user_id", userId).is("archived_at", null).order("position").order("created_at"),
    loadOpenPractice(supabase, userId, new Date(), strict),
  ]);
  return { habits: reader(strict).ok(habits).data ?? [], open };
}
