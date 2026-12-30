import type { WeightRow } from "@/app/(app)/perfil/body-data";
import { toHabitColor } from "@/domain/habit-colors";
import { netBalances } from "@/domain/ledger";
import { habitStreaks } from "@/domain/streaks";
import { frequencyFromRow } from "@/domain/weekdays";
import { loadDiscoverable, loadNotifyPrefs } from "@/lib/discover-data";
import { isFeedbackStatus, FEEDBACK_KIND_LABEL, FEEDBACK_STATUS_LABEL, type FeedbackKind } from "@/lib/feedback/feedback";
import { loadPerfilData } from "@/lib/perfil-data";
import { activityGrid, debtSummary, lastDays } from "@/lib/profile-view";
import { readRows } from "@/lib/read";
import { profileStreaks } from "@/lib/stats";
import { loadPlusAccess } from "@/lib/subscription-access";
import { loadWidgetDevices } from "@/lib/widget-devices";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";

/** Everything Perfil shows, worked out as the web page does. A part that could not be read is null: a retry, never a zero. */
export async function loadPerfil(client: Client, userId: string) {
  const data = await loadPerfilData(client as never, userId, loadMe(client, userId));
  if (data.missingProfile) throw new Error("no profile");
  const { profile, today, habitRows, debtRows, bodyEntries, record, goalsRead, dated, freezes } = data;
  const history = habitRows.map((h) => ({
    ...h,
    color: toHabitColor(h.color),
    dates: (dated.ok && dated.byHabit.get(h.id)) || [],
    frozen: freezes?.byHabit.get(h.id) ?? [],
    schedule: freezes?.schedules.get(h.id),
  }));
  const balances = netBalances(debtRows.map((d) => ({ id: d.id, debtorId: d.debtor_id, creditorId: d.creditor_id, amount: d.amount, paidAt: d.paid_at })), userId);
  return {
    profile,
    today,
    record: { won: record.won, lost: record.lost },
    debt: debtSummary([...balances.values()].reduce((a, b) => a + b, 0)),
    freezes: freezes ? { left: freezes.left, allowance: freezes.allowance } : null,
    progress: dated.ok
      ? {
          streaks: profileStreaks(history, today),
          strip: history.map((h) => {
            const s = habitStreaks(frequencyFromRow(h), h.dates, today, h.frozen, h.schedule);
            return { id: h.id, name: h.name, color: h.color, streak: { value: s.current, unit: s.unit }, week: lastDays(h.dates, today) };
          }),
          activity: activityGrid(history, today),
        }
      : null,
    goals: goalsRead.ok ? goalsRead.goals : null,
    body: (bodyEntries.ok ? bodyEntries.rows : null) as WeightRow[] | null,
  };
}
export type PerfilData = Awaited<ReturnType<typeof loadPerfil>>;

/** The profile and what Ajustes switches; null = that part could not be read. */
export async function loadAjustes(client: Client, userId: string) {
  const db = client as never;
  const orNull = <T,>(read: Promise<T>) => read.catch((): null => null);
  const [profile, discoverable, notify, devices, plus] = await Promise.all([
    loadMe(client, userId),
    orNull(loadDiscoverable(db, userId)),
    orNull(loadNotifyPrefs(db, userId)),
    orNull(loadWidgetDevices(db, userId)),
    orNull(loadPlusAccess(client)),
  ]);
  return { profile, discoverable, notify, devices, hasPlus: plus?.hasPlus ?? false };
}
export type AjustesData = Awaited<ReturnType<typeof loadAjustes>>;

/** The person's own reports, newest first. */
export async function loadComentarios(client: Client) {
  const rows = readRows(await client.from("feedback").select("id,kind,body,status,created_at").order("created_at", { ascending: false }).limit(20));
  return rows.map((f) => ({ id: f.id, body: f.body, at: f.created_at, kind: FEEDBACK_KIND_LABEL[f.kind as FeedbackKind] ?? f.kind, status: isFeedbackStatus(f.status) ? FEEDBACK_STATUS_LABEL[f.status] : f.status }));
}
