import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { ChallengeForm } from "@/components/ChallengeForm";
import { Card } from "@/components/ui/Card";
import { ButtonLink } from "@/components/ui/Button";
import {
  OPEN_CHALLENGE_STATUSES,
  openTermsByRival,
  parseNewChallengeParams,
  subRetoHabitId,
  subRetoTitle,
  takenHabitIds,
  parseRetoParam,
  parseRivalParam,
  resolveAddMode,
} from "@/lib/challenge-form";
import { createServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nuevo reto" };

export default async function NuevoRetoPage({
  searchParams,
}: {
  searchParams: Promise<{ habito?: string; amigo?: string; reto?: string }>;
}) {
  const { habito, amigo, reto } = await searchParams;
  const rivalParam = parseRivalParam(amigo);
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/bienvenida");

  const [{ data: friendships }, { data: habits }, { data: openRows }] = await Promise.all([
    supabase
      .from("friendships")
      .select("requester_id,addressee_id")
      .eq("status", "accepted"),
    supabase
      .from("habits")
      .select("id,name,icon,requires_photo,visibility")
      .eq("user_id", user.id)
      .is("archived_at", null)
      .order("position").order("created_at"),
    supabase
      .from("challenges")
      .select("id,creator_id,rival_id,creator_habit_id,rival_habit_id,status,frequency_type,target_per_week,weeks,fine_amount,stake_note,starts_on,timezone")
      .in("status", [...OPEN_CHALLENGE_STATUSES])
      .order("created_at", { ascending: false }),
  ]);
  // ?reto= opens Sub-reto on that challenge. ?amigo= only preselects the friend on Nuevo reto.
  const openTerms = openTermsByRival(openRows ?? [], user.id);
  const addMode = resolveAddMode(openTerms, { reto: parseRetoParam(reto), rival: rivalParam });

  const friendIds = (friendships ?? []).map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id));
  const { data: people } = friendIds.length
    ? await supabase.from("public_profiles").select("id,username,display_name").in("id", friendIds)
    : { data: [] };
  const friends = (people ?? []).flatMap((p) =>
    p.id && p.username && p.display_name ? [{ id: p.id, name: p.display_name, username: p.username }] : [],
  );
  const habitIds = [
    ...new Set(
      (openRows ?? []).flatMap((row) => [row.creator_habit_id, row.rival_habit_id].filter((id): id is string => !!id)),
    ),
  ];
  const openIds = [...new Set((openRows ?? []).map((row) => row.id))];
  const [{ data: namedHabits }, { data: itemRows }] = await Promise.all([
    habitIds.length
      ? supabase.from("habits").select("id,name").in("id", habitIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    openIds.length
      ? supabase
          .from("challenge_items")
          .select("challenge_id,status,creator_habit_id,rival_habit_id")
          .in("challenge_id", openIds)
      : Promise.resolve({ data: [] as { challenge_id: string; status: string; creator_habit_id: string | null; rival_habit_id: string | null }[] }),
  ]);
  const habitName = new Map((namedHabits ?? []).map((h) => [h.id, h.name]));
  for (const row of openRows ?? []) {
    const otherId = row.creator_id === user.id ? row.rival_id : row.creator_id;
    const terms = openTerms[otherId];
    if (!terms || terms.id !== row.id) continue;
    const friend = friends.find((f) => f.id === otherId);
    terms.title = subRetoTitle(habitName.get(subRetoHabitId(row, user.id) ?? "") ?? null, friend?.name);
    terms.takenHabitIds = takenHabitIds(
      (itemRows ?? []).filter((item) => item.challenge_id === row.id),
      row.creator_id === user.id,
    );
  }

  const all = habits ?? [];
  const params = parseNewChallengeParams(new URLSearchParams(habito ? { habito } : {}));
  const fromHabit = params.habitId ? all.find((h) => h.id === params.habitId) : undefined;
  const fromFriend = rivalParam ? friends.find((f) => f.id === rivalParam) : undefined;
  const back = addMode
    ? { href: `/retos/${addMode.terms.id}`, label: "Reto" }
    : fromHabit
    ? { href: `/habitos/${fromHabit.id}`, label: fromHabit.name }
    : fromFriend
      ? { href: `/@${fromFriend.username}`, label: fromFriend.name.split(" ")[0] }
      : { href: "/retos", label: "Retos" };
  const options = all
    .filter((h) => h.visibility !== "private")
    .map((h) => ({ id: h.id, name: h.name, icon: h.icon, requiresPhoto: h.requires_photo }));

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href={back.href} className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        {back.label}
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">
        {addMode
          ? "Agregar sub-reto"
          : fromFriend
            ? `Retar a ${fromFriend.name.split(" ")[0]}`
            : fromHabit
              ? "Retar a un amigo"
              : "Nuevo reto"}
      </h1>

      {fromHabit?.visibility === "private" ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">
            Este hábito es solo para ti. Cámbialo a Amigos o Público para retar.
          </p>
          <ButtonLink variant="secondary" href={`/habitos/${fromHabit.id}`}>
            Cambiar visibilidad
          </ButtonLink>
        </Card>
      ) : friends.length === 0 ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">Solo puedes retar a tus amigos. Agrega a alguien primero.</p>
          <ButtonLink variant="secondary" href="/amigos">
            Ir a Amigos
          </ButtonLink>
          <ButtonLink variant="secondary" href="/retos/practica">
            Probar un reto solo
          </ButtonLink>
        </Card>
      ) : options.length === 0 ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">
            Necesitas un hábito visible para tus amigos (Amigos o Público) para crear un reto.
          </p>
          <ButtonLink variant="secondary" href="/habitos/nuevo">
            Crear hábito
          </ButtonLink>
        </Card>
      ) : (
        <ChallengeForm
          key={addMode ? addMode.terms.id : "nuevo"}
          friends={friends}
          habits={options}
          initialHabitId={fromHabit?.id ?? null}
          habitLocked={Boolean(fromHabit)}
          initialRivalId={fromFriend?.id ?? null}
          openTerms={openTerms}
          initialMode={addMode ? "sub" : "new"}
          initialChallengeId={addMode?.terms.id ?? null}
        />
      )}
    </main>
  );
}
