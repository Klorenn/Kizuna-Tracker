import { groupChipsByHabit } from "@/domain/group-habits";
import { localDate } from "@/domain/dates";
import { tripChipForToday } from "@/domain/outing-memory";
import { loadMyGroups } from "@/lib/groups-data";
import { loadMyMonth, type Rpc } from "@/lib/outings-data";
import { loadMyTrips } from "@/lib/trips-data";
import { loadMe } from "../data/viewer";
import type { Client } from "../data/use-saved";
import { pokeHoySync } from "./poke";

export type ScheduledHabit = { id: string; name: string; icon: string; starts_on: string };
/** What surrounds the habit list of Hoy. The list itself has its own copy and queue (store.ts). */
export type HoyExtras = {
  /** outings done this month; null when the read failed */
  month: number | null;
  trip: { tripId: string; name: string } | null;
  hasFriend: boolean;
  hasPush: boolean;
  /** all-time check-ins; null on a failed read (never celebrates) */
  totalCheckins: number | null;
  scheduled: ScheduledHabit[];
  archivedCount: number;
  groups: Record<string, { name: string; color: string }>;
};

export async function loadExtras(client: Client, userId: string, now: Date = new Date()): Promise<HoyExtras> {
  const rpc: Rpc = async (fn, args) => {
    const { data, error } = await client.rpc(fn as never, args as never);
    return { data, error: error ? { message: error.message } : null };
  };
  // a failed count reads as done: never nag on an error
  const has = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count, error } = await q;
    return error ? true : (count ?? 0) > 0;
  };
  const head = { count: "exact", head: true } as const;
  const [me, month, trips, groups, hasFriend, webPush, devicePush, checkins, scheduled, archived] = await Promise.all([
    loadMe(client, userId),
    loadMyMonth(rpc),
    loadMyTrips(rpc),
    loadMyGroups(client as never),
    has(client.from("friendships").select("id", head).eq("status", "accepted").or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)),
    has(client.from("push_subscriptions").select("user_id", head).eq("user_id", userId)),
    has(client.from("device_push_tokens").select("user_id", head).eq("user_id", userId)),
    client.from("checkins").select("id", head).eq("user_id", userId),
    client.from("habits").select("id,name,icon,starts_on").eq("user_id", userId).not("starts_on", "is", null).order("starts_on"),
    client.from("habits").select("id", head).eq("user_id", userId).not("archived_at", "is", null).is("starts_on", null),
  ]);
  const today = localDate(now, me.timezone);
  let waiting = (scheduled.data ?? []).filter((h): h is ScheduledHabit => h.starts_on !== null);
  // its day has come and the cron has not started it yet: start it now and read Hoy again
  if (waiting.some((h) => h.starts_on <= today)) {
    const { data } = await client.rpc("activate_due_habits");
    if ((data ?? 0) > 0) pokeHoySync();
    waiting = waiting.filter((h) => h.starts_on > today);
  }
  const trip = trips.ok ? tripChipForToday(trips.data.map((t) => ({ id: t.id, name: t.name, stops: t.stops.map((s) => ({ startsOn: s.startsOn, endsOn: s.endsOn })) })), today) : null;
  return {
    month: month.ok ? month.data.completed : null,
    trip: trip ? { tripId: trip.tripId, name: trip.name } : null,
    hasFriend,
    hasPush: webPush || devicePush,
    totalCheckins: checkins.error ? null : (checkins.count ?? 0),
    scheduled: waiting,
    archivedCount: archived.error ? 0 : (archived.count ?? 0),
    groups: groups.ok ? Object.fromEntries([...groupChipsByHabit(groups.data)].map(([id, g]) => [id, { name: g.name, color: g.color }])) : {},
  };
}
