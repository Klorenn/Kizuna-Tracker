import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OfflineLink } from "@/components/OfflineLink";
import { ChallengeEditForm } from "@/components/ChallengeEditForm";
import { localDate } from "@/domain/dates";
import {
  canEditChallenge,
  minEditableWeeks,
  normalizeStakeNote,
  stakeCategoryFromStored,
} from "@/lib/challenge-form";
import { challengeFrequency } from "@/lib/challenge-view";
import { createServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editar reto" };

export default async function EditarRetoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/bienvenida");

  const { data: row } = await supabase
    .from("challenges")
    .select("id,creator_id,rival_id,status,frequency_type,target_per_week,weeks,fine_amount,stake_note,starts_on,timezone")
    .eq("id", id)
    .maybeSingle();
  if (!row) notFound();

  const mine = row.creator_id === user.id;
  const back = row.status === "proposed" ? "/retos" : `/retos/${row.id}`;
  if (!canEditChallenge(row.status, mine)) redirect(back);

  const [{ data: rival }, { count }] = await Promise.all([
    supabase.from("profiles").select("first_name").eq("id", row.rival_id).maybeSingle(),
    supabase.from("challenge_periods").select("id", { count: "exact", head: true }).eq("challenge_id", row.id),
  ]);
  const { count: liveItems } = await supabase
    .from("challenge_items")
    .select("id", { count: "exact", head: true })
    .eq("challenge_id", row.id)
    .in("status", ["proposed", "active"]);

  const today = localDate(new Date(), row.timezone);
  const note = normalizeStakeNote(row.stake_note) ?? "";

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href={back} className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        {row.status === "proposed" ? "Retos" : "Reto"}
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">Editar reto</h1>
      <ChallengeEditForm
        id={row.id}
        otherName={rival?.first_name?.trim() || "tu amigo"}
        frequency={challengeFrequency(row)}
        weeks={row.weeks}
        minWeeks={minEditableWeeks(row.starts_on, today)}
        fineAmount={row.fine_amount}
        stakeNote={note}
        stakeCategory={stakeCategoryFromStored(row.fine_amount, row.stake_note)}
        frequencyLocked={(count ?? 0) > 0}
        severalItems={(liveItems ?? 0) > 1}
        doneHref={back}
      />
    </main>
  );
}
