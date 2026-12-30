import { formatCLP, formatSignedCLP, netBalances } from "@/domain/ledger";
import { avatarUrl } from "@/lib/avatar";
import { firstName } from "@/lib/challenge-view";
import { debtReason, type FailedItemRow } from "@/lib/debt-reason";
import { fetchAll } from "@/lib/paginate";
import { readRows } from "@/lib/read";
import { reader, type Db } from "../retos/strict-data";

const DELETED = "Cuenta eliminada";
const HISTORY_LIMIT = 30;

/** Every debt the person is part of: balances are summed from all of them, so a capped read would misreport money. */
export const loadDebtRows = (supabase: Db) =>
  fetchAll((from, to) =>
    supabase
      .from("debts")
      .select("id,challenge_id,period_start,debtor_id,creditor_id,amount,paid_at,created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
export type DebtRow = Awaited<ReturnType<typeof loadDebtRows>>[number];

export const ledgerOf = (debts: DebtRow[]) =>
  debts.map((d) => ({ id: d.id, debtorId: d.debtor_id, creditorId: d.creditor_id, amount: d.amount, paidAt: d.paid_at }));

/** What Deudas says about those debts: the net line, one row per friend and the last 30 of the history. */
export async function loadDebtsView(supabase: Db, userId: string, debts: DebtRow[], balances: ReturnType<typeof netBalances>, strict = false) {
  const { or } = reader(strict);
  const otherOf = (d: { debtor_id: string; creditor_id: string }) => (d.debtor_id === userId ? d.creditor_id : d.debtor_id);
  const people = [...new Set(debts.map(otherOf))];
  const challengeIds = [...new Set(debts.map((d) => d.challenge_id))];

  // Challenge (with the two habit names) and profiles are independent: one level, not three.
  // A habit the viewer cannot read comes back null, as it did when habits were read on their own.
  const [challengesRes, profilesRes, failedItems] = await Promise.all([
    challengeIds.length
      ? supabase
          .from("challenges")
          .select(
            "id,creator_id,creator_habit_id,rival_habit_id,frequency_type,target_per_week,weeks,starts_on,creator_habit:habits!creator_habit_id(name),rival_habit:habits!rival_habit_id(name)",
          )
          .in("id", challengeIds)
      : Promise.resolve({ data: [] }),
    people.length
      ? supabase.from("public_profiles").select("id,display_name,avatar_path,avatar_preset").in("id", people)
      : Promise.resolve({
          data: [] as { id: string | null; display_name: string | null; avatar_path: string | null; avatar_preset: number | null }[],
        }),
    // sub-reto outcomes behind each debt (periods closed before sub-retos have none: legacy reason)
    challengeIds.length
      ? fetchAll<unknown>((from, to) =>
          supabase
            .from("challenge_item_results")
            .select(
              "challenge_id,period_start,player_id,item:challenge_items(creator_habit:habits!creator_habit_id(name),rival_habit:habits!rival_habit_id(name))",
            )
            .eq("met", false)
            .in("challenge_id", challengeIds)
            .order("id")
            .range(from, to),
        ).then((rows) => rows as FailedItemRow[], or<FailedItemRow[]>([]))
      : Promise.resolve([] as FailedItemRow[]),
  ]);
  const challengeRows = readRows(challengesRes);
  const profiles = readRows(profilesRes);
  const challenges = new Map(challengeRows.map((c) => [c.id, c]));
  // A profile missing from public_profiles is a deleted account.
  const nameOf = new Map(profiles.flatMap((p) => (p.id ? [[p.id, p.display_name ?? ""] as const] : [])));
  const profileOf = new Map(profiles.flatMap((p) => (p.id ? [[p.id, p] as const] : [])));
  const personName = (id: string) => (nameOf.has(id) ? nameOf.get(id) || DELETED : DELETED);
  const shortName = (id: string) => (nameOf.has(id) ? firstName(nameOf.get(id), DELETED) : DELETED);

  /** "Agua, Gym · semana 2": the debtor's failed sub-retos and the period's position in the challenge. */
  const reason = (d: (typeof debts)[number]) => debtReason(d, challenges.get(d.challenge_id), failedItems);

  const total = [...balances.values()].reduce((a, b) => a + b, 0);
  const totalLine = total === 0 ? "$0 · estás a mano" : `${formatSignedCLP(total)} ${total > 0 ? "a tu favor" : "en tu contra"}`;

  const friends = people
    .map((id) => {
      const balance = balances.get(id) ?? 0;
      const unpaid = debts.filter((d) => otherOf(d) === id && !d.paid_at);
      return { id, balance, unpaid, owedToMe: unpaid.filter((d) => d.creditor_id === userId) };
    })
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
    .map((f) => {
      const name = shortName(f.id);
      const title =
        f.balance > 0
          ? `${name} te debe ${formatCLP(f.balance)}`
          : f.balance < 0
            ? `Le debes ${formatCLP(-f.balance)} a ${name}`
            : `${name} y tú están a mano`;
      const mineOwed = f.unpaid.filter((d) => d.debtor_id === userId);
      const sub =
        f.balance === 0
          ? f.unpaid.length > 0
            ? "Las deudas se compensan"
            : "Sin deudas pendientes"
          : f.balance > 0
            ? f.unpaid.length === 1
              ? `Reto ${reason(f.unpaid[0])}`
              : `${f.unpaid.length} deudas pendientes`
            : mineOwed.length === 1
              ? `Reto ${reason(mineOwed[0])} · solo ${name} puede marcarla como pagada`
              : `Solo ${name} puede marcarlas como pagadas`;
      const profile = profileOf.get(f.id);
      return {
        id: f.id,
        fullName: personName(f.id),
        src: avatarUrl(profile?.avatar_path ?? null),
        preset: profile?.avatar_preset ?? null,
        deleted: !profile,
        title,
        sub,
        /** Only when it is unambiguous: they owe me net, through exactly one debt. Otherwise per row in Historial. */
        payable: f.balance > 0 && f.owedToMe.length === 1 ? f.owedToMe[0].id : null,
      };
    });

  // That single debt already has its button on the friend card. Historial keeps the status.
  const markedOnFriend = new Set(friends.map((f) => f.payable));
  const history = debts.slice(0, HISTORY_LIMIT).map((d) => {
    const mineCredit = d.creditor_id === userId;
    return {
      id: d.id,
      who: d.debtor_id === userId ? "Tú" : shortName(d.debtor_id),
      to: mineCredit ? "tú" : shortName(d.creditor_id),
      reason: reason(d),
      amount: d.amount,
      paid: Boolean(d.paid_at),
      action: !mineCredit ? null : d.paid_at ? ("unmark" as const) : markedOnFriend.has(d.id) ? null : ("mark" as const),
    };
  });
  return { totalLine, friends, history };
}
