import {
  OPEN_CHALLENGE_STATUSES,
  openTermsByRival,
  parseRetoParam,
  parseRivalParam,
  resolveAddMode,
  subRetoHabitId,
  subRetoTitle,
  takenHabitIds,
} from "@/lib/challenge-form";
import { reader, type Db } from "../strict-data";

/** What "Nuevo reto" needs whatever the link said: friends, own habits and the open challenges a sub-reto can join. */
export async function loadNewChallenge(supabase: Db, userId: string, strict = false) {
  const { ok } = reader(strict);
  const [friendshipsRes, habitsRes, openRes] = await Promise.all([
    supabase.from("friendships").select("requester_id,addressee_id").eq("status", "accepted"),
    supabase
      .from("habits")
      .select("id,name,icon,requires_photo,visibility")
      .eq("user_id", userId)
      .is("archived_at", null)
      .order("position").order("created_at"),
    supabase
      .from("challenges")
      .select("id,creator_id,rival_id,creator_habit_id,rival_habit_id,status,frequency_type,target_per_week,weeks,fine_amount,stake_note,starts_on,timezone")
      .in("status", [...OPEN_CHALLENGE_STATUSES])
      .order("created_at", { ascending: false }),
  ]);
  const openRows = ok(openRes).data ?? [];
  const openTerms = openTermsByRival(openRows, userId);

  const friendIds = (ok(friendshipsRes).data ?? []).map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
  const { data: people } = friendIds.length
    ? ok(await supabase.from("public_profiles").select("id,username,display_name").in("id", friendIds))
    : { data: [] };
  const friends = (people ?? []).flatMap((p) =>
    p.id && p.username && p.display_name ? [{ id: p.id, name: p.display_name, username: p.username }] : [],
  );
  const habitIds = [
    ...new Set(openRows.flatMap((row) => [row.creator_habit_id, row.rival_habit_id].filter((id): id is string => !!id))),
  ];
  const openIds = [...new Set(openRows.map((row) => row.id))];
  const [{ data: namedHabits }, { data: itemRows }] = await Promise.all([
    habitIds.length
      ? supabase.from("habits").select("id,name").in("id", habitIds).then(ok)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    openIds.length
      ? supabase
          .from("challenge_items")
          .select("challenge_id,status,creator_habit_id,rival_habit_id")
          .in("challenge_id", openIds)
          .then(ok)
      : Promise.resolve({ data: [] as { challenge_id: string; status: string; creator_habit_id: string | null; rival_habit_id: string | null }[] }),
  ]);
  const habitName = new Map((namedHabits ?? []).map((h) => [h.id, h.name]));
  for (const row of openRows) {
    const otherId = row.creator_id === userId ? row.rival_id : row.creator_id;
    const terms = openTerms[otherId];
    if (!terms || terms.id !== row.id) continue;
    const friend = friends.find((f) => f.id === otherId);
    terms.title = subRetoTitle(habitName.get(subRetoHabitId(row, userId) ?? "") ?? null, friend?.name);
    terms.takenHabitIds = takenHabitIds(
      (itemRows ?? []).filter((item) => item.challenge_id === row.id),
      row.creator_id === userId,
    );
  }
  const habits = (ok(habitsRes).data ?? []).map((h) => ({
    id: h.id,
    name: h.name,
    icon: h.icon,
    requiresPhoto: h.requires_photo,
    visibility: h.visibility as string,
  }));
  return { friends, habits, openTerms };
}
export type NewChallengeData = Awaited<ReturnType<typeof loadNewChallenge>>;

/** The screen for its link: `?reto=` opens Sub-reto on that challenge, `?amigo=` only preselects the friend, `?habito=` locks the habit. */
export function newChallengeView(data: NewChallengeData, link: { habito?: string; amigo?: string; reto?: string }) {
  const { friends, habits, openTerms } = data;
  const rivalParam = parseRivalParam(link.amigo);
  const addMode = resolveAddMode(openTerms, { reto: parseRetoParam(link.reto), rival: rivalParam });
  const fromHabit = link.habito ? habits.find((h) => h.id === link.habito) : undefined;
  const fromFriend = rivalParam ? friends.find((f) => f.id === rivalParam) : undefined;
  const back = addMode
    ? { href: `/retos/${addMode.terms.id}`, label: "Reto" }
    : fromHabit
      ? { href: `/habitos/${fromHabit.id}`, label: fromHabit.name }
      : fromFriend
        ? { href: `/@${fromFriend.username}`, label: fromFriend.name.split(" ")[0] }
        : { href: "/retos", label: "Retos" };
  const title = addMode
    ? "Agregar sub-reto"
    : fromFriend
      ? `Retar a ${fromFriend.name.split(" ")[0]}`
      : fromHabit
        ? "Retar a un amigo"
        : "Nuevo reto";
  const options = habits
    .filter((h) => h.visibility !== "private")
    .map(({ id, name, icon, requiresPhoto }) => ({ id, name, icon, requiresPhoto }));
  return { addMode, fromHabit, fromFriend, back, title, options };
}
