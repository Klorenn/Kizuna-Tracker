import { friendKindFromStored, type FriendKind } from "@/domain/friend-kind";
import { localDate } from "@/domain/dates";
import { loadFeedPage } from "@/lib/activity-feed";
import { avatarUrl } from "@/lib/avatar";
import { loadPeople, PAGE_SIZE, SUGGESTION_COUNT, SUGGESTION_POOL, type Person } from "@/lib/discover-data";
import type { FeedCursor, FeedFilter, FeedPage } from "@/lib/feed";
import { loadFriendProfile, type FriendProfileData } from "@/lib/friend-profile-data";
import { friendStatusText, viewerState, type ViewerState } from "@/lib/friend-view";
import { friendStreaks } from "@/lib/friends-data";
import { friendshipPairFilter } from "@/lib/friendship-filter";
import { nudgeStateOf, type NudgeState } from "@/lib/nudge";
import { loadOwnActivity } from "@/lib/own-activity";
import type { activityGrid } from "@/lib/profile-view";
import { toPublicProfileView, type PublicProfileRow, type PublicProfileView } from "@/lib/public-profile";
import { read, readRows } from "@/lib/read";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";
import type { PersonRowData } from "./PersonRow";

export type AmigosData = {
  timezone: string;
  /** requests to answer; `id` is the friendship */
  incoming: ({ id: string } & PersonRowData)[];
  /** requests waiting for an answer; `id` is the person */
  sent: ({ id: string } & PersonRowData)[];
  friends: ({ id: string; status: string | null } & PersonRowData)[];
  /** the streaks could not be read: a retry line, never a false "Sin racha activa" */
  streaksFailed: boolean;
};

/** Requests and friends of the Amigos tab. */
export async function loadAmigos(client: Client, userId: string): Promise<AmigosData> {
  const [me, res] = await Promise.all([
    loadMe(client, userId),
    client.from("friendships").select("id,requester_id,addressee_id,status").order("created_at", { ascending: false }).limit(1000),
  ]);
  const rows = readRows(res).map((f) => ({ ...f, other: f.requester_id === userId ? f.addressee_id : f.requester_id }));
  const accepted = rows.filter((f) => f.status === "accepted");
  const [streaks, people] = await Promise.all([
    friendStreaks(client as never, accepted.map((f) => f.other), localDate(new Date(), me.timezone)).catch(() => ({ ok: false as const })),
    rows.length ? client.from("public_profiles").select("id,username,display_name,avatar_path,avatar_preset").in("id", rows.map((f) => f.other)).then(readRows) : [],
  ]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const card = (id: string): PersonRowData => {
    const p = byId.get(id);
    return { username: p?.username ?? "", displayName: p?.display_name ?? "Usuario", avatarSrc: avatarUrl(p?.avatar_path), avatarPreset: p?.avatar_preset ?? null };
  };
  const pending = rows.filter((f) => f.status === "pending");
  return {
    timezone: me.timezone,
    incoming: pending.filter((f) => f.addressee_id === userId).map((f) => ({ id: f.id, ...card(f.other) })),
    sent: pending.filter((f) => f.requester_id === userId).map((f) => ({ id: f.other, ...card(f.other) })).filter((p) => p.username),
    friends: accepted
      .map((f) => {
        const s = streaks.ok ? streaks.streaks.get(f.other) : undefined;
        return { id: f.other, status: s ? friendStatusText(s) : null, ...card(f.other) };
      })
      .filter((p) => p.username)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "es")),
    streaksFailed: !streaks.ok,
  };
}

/** A page of friends' check-ins, newest first. */
export const loadActividad = (client: Client, userId: string, opts: { filter?: FeedFilter; cursor?: FeedCursor | null } = {}): Promise<FeedPage> =>
  // the reads start at once and wait for the timezone only to write the times; a failed profile must not reject alone
  loadFeedPage(client as never, userId, { ...opts, timezone: loadMe(client, userId).then((me) => me.timezone).catch(() => "UTC") });

export type PeoplePage = { people: Person[]; hasMore: boolean };

/** A page of Explorar. `query` is already normalized (`normalizeQuery`). */
export async function loadPeoplePage(client: Client, query: string | null, offset = 0, limit = PAGE_SIZE): Promise<PeoplePage> {
  const r = await loadPeople({ query, offset, limit, client: client as never });
  if (!r.ok) throw new Error(r.error);
  return { people: r.people, hasMore: r.hasMore };
}

/** Amigos > Sugerencias: people with a pending request already have their own lists. */
export async function loadSuggestions(client: Client): Promise<Person[]> {
  const { people } = await loadPeoplePage(client, null, 0, SUGGESTION_POOL);
  return people.filter((p) => p.relation === "none").slice(0, SUGGESTION_COUNT);
}

export type FriendCard = { id: string; username: string; name: string; avatar: string | null; avatarPreset?: number | null };
export type PersonaData =
  | { view: "unavailable" }
  | { view: "friend"; timezone: string; friend: FriendCard; data: FriendProfileData; kind: FriendKind | null; ownActivity: ReturnType<typeof activityGrid> | null; nudge: NudgeState }
  | { view: "public"; state: ViewerState; friendshipId: string | null; profile: PublicProfileView };

/** /@usuario: the rich view of a friend, the public one of anybody else (yourself included). */
export async function loadPersona(client: Client, userId: string, username: string): Promise<PersonaData> {
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return { view: "unavailable" };
  const [me, found] = await Promise.all([
    loadMe(client, userId),
    client.from("public_profiles").select("id,username,display_name,avatar_path,avatar_preset").eq("username", username).maybeSingle(),
  ]);
  const target = read(found);
  const today = localDate(new Date(), me.timezone);
  let state: ViewerState = "stranger";
  let friendshipId: string | null = null;
  if (target?.id) {
    const id = target.id;
    const f = read(await client.from("friendships").select("id,requester_id,addressee_id,status").or(friendshipPairFilter(userId, id)).maybeSingle());
    state = viewerState(userId, id, f);
    friendshipId = f?.id ?? null;
    if (state === "friend") {
      const [data, label, own, nudge] = await Promise.all([
        loadFriendProfile(client as never, userId, id, today, me.timezone),
        client.from("friend_labels").select("kind").eq("user_id", userId).eq("friend_id", id).maybeSingle(),
        loadOwnActivity(client as never, userId, today),
        // decoration: a failed read hides the button
        client.rpc("nudge_state", { p_receiver: id }),
      ]);
      // nothing could be read (the network went away): keep the saved copy
      if (data.failed.length === 3) throw new Error("friend profile failed");
      return {
        view: "friend",
        timezone: me.timezone,
        friend: { id, username: target.username ?? username, name: target.display_name ?? "Tu amigo", avatar: avatarUrl(target.avatar_path), avatarPreset: target.avatar_preset },
        data,
        kind: label.error ? null : friendKindFromStored(label.data?.kind),
        ownActivity: own.ok ? own.grid : null,
        nudge: nudgeStateOf(nudge.error ? null : nudge.data),
      };
    }
  }
  const row = read(await client.rpc("public_profile", { p_username: username })) as unknown as PublicProfileRow | null;
  // someone with a pending request (and yourself) is shown even with no public habits
  const known = state === "stranger" ? null : target;
  if (!row && !known?.username) return { view: "unavailable" };
  const shown = row ?? { username: known!.username!, displayName: known!.display_name ?? known!.username!, avatarPath: known!.avatar_path, avatarPreset: known!.avatar_preset, habits: [] };
  return { view: "public", state, friendshipId, profile: toPublicProfileView(shown, today) };
}

export type Inviter = { username: string; displayName: string; avatarPath?: string | null; avatarPreset?: number | null };

/** Who sent this invite; null when it does not exist or is over. */
export const loadInvite = async (client: Client, code: string): Promise<Inviter | null> => read(await client.rpc("invite_preview", { p_code: code })) as Inviter | null;
