import { localDate } from "@/domain/dates";
import { canEditChallenge, minEditableWeeks, normalizeStakeNote, stakeCategoryFromStored } from "@/lib/challenge-form";
import { challengeFrequency } from "@/lib/challenge-view";
import { reader, type Db } from "../../strict-data";

/** "Editar reto": null when it does not exist; `form` is null when this person cannot change it (go to `back`). */
export async function loadChallengeEdit(supabase: Db, userId: string, id: string, strict = false) {
  const { ok } = reader(strict);
  const { data: row } = ok(
    await supabase
      .from("challenges")
      .select("id,creator_id,rival_id,status,frequency_type,target_per_week,weeks,fine_amount,stake_note,starts_on,timezone")
      .eq("id", id)
      .maybeSingle(),
  );
  if (!row) return null;
  const back = row.status === "proposed" ? "/retos" : `/retos/${row.id}`;
  const backLabel = row.status === "proposed" ? "Retos" : "Reto";
  if (!canEditChallenge(row.status, row.creator_id === userId)) return { back, backLabel, form: null };

  const [rival, periods, liveItems] = await Promise.all([
    supabase.from("profiles").select("first_name").eq("id", row.rival_id).maybeSingle(),
    supabase.from("challenge_periods").select("id", { count: "exact" }).eq("challenge_id", row.id).limit(1),
    supabase
      .from("challenge_items")
      .select("id", { count: "exact" })
      .eq("challenge_id", row.id)
      .in("status", ["proposed", "active"])
      .limit(1),
  ]);
  return {
    back,
    backLabel,
    form: {
      id: row.id,
      otherName: ok(rival).data?.first_name?.trim() || "tu amigo",
      frequency: challengeFrequency(row),
      weeks: row.weeks,
      minWeeks: minEditableWeeks(row.starts_on, localDate(new Date(), row.timezone)),
      fineAmount: row.fine_amount,
      stakeNote: normalizeStakeNote(row.stake_note) ?? "",
      stakeCategory: stakeCategoryFromStored(row.fine_amount, row.stake_note),
      frequencyLocked: (ok(periods).count ?? 0) > 0,
      severalItems: (ok(liveItems).count ?? 0) > 1,
      doneHref: back,
    },
  };
}
