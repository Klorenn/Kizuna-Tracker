import { loadMyMap, loadMyMonth, loadMyOutingInvite, type MapPayload, type MonthPayload, type OutingInviteView, type Rpc } from "@/lib/outings-data";
import { readRows } from "@/lib/read";
import { loadMyMonthIndex, loadMyTrips, type MonthIndexRow, type TripView } from "@/lib/trips-data";
import type { Client } from "../data/use-saved";

export type Friend = { id: string; name: string };
export type MapData = { month: MonthPayload; map: MapPayload; friends: Friend[] };

/** The loaders of the web turn an error into `ok: false`; here a failed read is thrown, so the saved copy stays. */
const rpcOf = (client: Client): Rpc => async (fn, args) => {
  const { data, error } = args ? await client.rpc(fn, args as never) : await client.rpc(fn);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return { data, error: null };
};

function must<T>(res: { ok: true; data: T } | { ok: false }): T {
  if (!res.ok) throw new Error("unexpected map data");
  return res.data;
}

async function loadFriends(client: Client, userId: string): Promise<Friend[]> {
  const rows = readRows(await client.from("friendships").select("requester_id,addressee_id").eq("status", "accepted"));
  const ids = rows.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id));
  if (ids.length === 0) return [];
  const people = readRows(await client.from("public_profiles").select("id,display_name").in("id", ids));
  return people.flatMap((p) => (p.id && p.display_name ? [{ id: p.id, name: p.display_name }] : []));
}

export async function loadMapa(client: Client, userId: string): Promise<MapData> {
  const rpc = rpcOf(client);
  const [month, map, friends] = await Promise.all([loadMyMonth(rpc), loadMyMap(rpc), loadFriends(client, userId)]);
  return { month: must(month), map: must(map), friends };
}

export const loadTrips = async (client: Client): Promise<TripView[]> => must(await loadMyTrips(rpcOf(client)));
export const loadMonths = async (client: Client): Promise<MonthIndexRow[]> => must(await loadMyMonthIndex(rpcOf(client)));
/** The invitation to this outing, if this person has one. */
export const loadInvite = (client: Client, outingId: string): Promise<OutingInviteView | null> => loadMyOutingInvite(rpcOf(client), outingId);
