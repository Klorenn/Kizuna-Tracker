import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { applyDetail, applyMembers, EMPTY_OVERLAY, type Overlay } from "@/components/groups/detail/group-view";
import { canCreateGroup, linkedHabitIds, type GroupHabitCandidate } from "@/domain/group-habits";
import { normalizeInviteCode } from "@/domain/groups";
import { loadHabitCandidates } from "@/lib/group-habits-data";
import type { GroupActions, GroupBoardRow, GroupDetail, GroupInvitePreview, GroupLoaded, GroupPublicPreview, GroupWallCursor, GroupWallItem } from "@/lib/groups-contract";
import { EXPLORE_PAGE_SIZE, loadExploreGroups, loadGroupBoard, loadGroupDetail, loadGroupHistory, loadGroupWall, loadGroupWeek, loadMyGroups, loadPublicPreview } from "@/lib/groups-data";
import type { GroupFineActions } from "@/lib/groups-fines-contract";
import { loadGroupFineState, loadGroupFund, loadGroupRejected } from "@/lib/groups-fines-data";
import { signProofUrls } from "@/lib/sign-proofs";
import { actions } from "../api/actions";
import { useSession } from "../auth/session";
import { useSaved, type Client, type Saved } from "../data/use-saved";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";

/** The writes, with the web's own contracts. */
export const GROUP: GroupActions = actions.grupos;
export const FINES: GroupFineActions = actions.multas;

/** The shared loaders answer `{ ok: false }`; a saved read has to throw so the last copy stays. */
export function must<T>(r: GroupLoaded<T>): T {
  if (r.ok) return r.data;
  throw new Error(r.error);
}
/** Same, but "no such group for you" is an answer: null. */
const mustOrGone = <T>(r: GroupLoaded<T>): T | null => (!r.ok && r.notFound ? null : must(r));

// one group ------------------------------------------------------------------------------------------------------------

export const loadDetail = async (client: Client, id: string) => mustOrGone(await loadGroupDetail(id, client));

/** The reads of the group page, each saved on its own: one that fails never takes the others down. */
export function useGroup(id: string) {
  const detail = useSaved(["grupo", id, "detalle"], (c) => loadDetail(c, id));
  const board = useSaved(["grupo", id, "tablero"], async (c) => must(await loadGroupBoard(id, c)));
  const history = useSaved(["grupo", id, "semanas"], async (c) => must(await loadGroupHistory(id, undefined, c)));
  const fine = useSaved(["grupo", id, "multa"], async (c) => must(await loadGroupFineState(id, c)));
  const fund = useSaved(["grupo", id, "fondo"], async (c) => must(await loadGroupFund(id, c)));
  const rejected = useSaved(["grupo", id, "rechazadas"], async (c) => must(await loadGroupRejected(id, c)));
  return { detail, board, history, fine, fund, rejected };
}

/** Shows at once, on the saved copy, what the server just accepted; the read behind it then brings the real data. */
export function useGroupPatch(id: string): (o: Partial<Overlay>) => void {
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? "";
  return useCallback(
    (o) => {
      const overlay = { ...EMPTY_OVERLAY, ...o };
      client.setQueryData<GroupDetail | null>([userId, "grupo", id, "detalle"], (d) => d && applyDetail(d, overlay));
      client.setQueryData<GroupBoardRow[]>([userId, "grupo", id, "tablero"], (rows) => rows && (applyMembers(rows, overlay) ?? undefined));
    },
    [client, id, userId],
  );
}

/** Who complied in one closed week. */
export const useWeek = (id: string, week: string) => useSaved(["grupo", id, "semana", week], async (c) => must(await loadGroupWeek(id, week, c)));

// lists with "Ver más" ---------------------------------------------------------------------------------------------------

export type Pages<P> = Saved<P[]> & { more: () => void; hasMore: boolean; loadingMore: boolean; moreFailed: boolean };

/** `useSaved` for a list that grows with "Ver más". A refresh reads again every page on screen; leaving keeps only the first. */
export function usePages<P, C>(key: readonly unknown[], load: (client: Client, cursor: C | null) => Promise<P>, next: (last: P, all: P[]) => C | null): Pages<P> {
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? "";
  const id = JSON.stringify([userId, ...key]);
  const q = useInfiniteQuery({
    queryKey: [userId, ...key],
    initialPageParam: null as C | null,
    queryFn: ({ pageParam }) => load(supabase(), pageParam as C | null),
    getNextPageParam: next,
    enabled: userId !== "",
  });
  useEffect(
    () => () =>
      void client.setQueryData<InfiniteData<P, C | null>>(JSON.parse(id) as unknown[], (d) =>
        d && d.pages.length > 1 ? { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) } : d,
      ),
    [client, id],
  );
  const paused = q.fetchStatus === "paused";
  return {
    data: q.data?.pages,
    savedAt: q.dataUpdatedAt || null,
    refreshing: q.isFetching && !q.isFetchingNextPage,
    failed: (q.isError && !q.isFetchNextPageError) || (paused && !q.isFetchingNextPage),
    refresh: async () => void (await q.refetch({ cancelRefetch: false })),
    more: () => void q.fetchNextPage(),
    hasMore: q.hasNextPage,
    loadingMore: q.isFetchingNextPage && !paused,
    moreFailed: q.isFetchNextPageError || (q.isFetchingNextPage && paused),
  };
}

export type WallPage = { items: GroupWallItem[]; next: GroupWallCursor | null; /** path to signed URL */ urls: Record<string, string> };

/** One page of the wall with its photos already signed (one call, the person's own session). */
export async function loadWallPage(client: Client, id: string, cursor: GroupWallCursor | null): Promise<WallPage> {
  const page = must(await loadGroupWall(id, cursor, undefined, client));
  return { ...page, urls: await signProofUrls(client, page.items.flatMap((i) => (i.photoPath ? [i.photoPath] : []))) };
}
export const useWall = (id: string) => usePages<WallPage, GroupWallCursor>(["grupo", id, "muro"], (c, cursor) => loadWallPage(c, id, cursor), (last) => last.next);

export type ExplorePage = { groups: GroupPublicPreview[]; hasMore: boolean };
export const loadExplorePage = async (client: Client, query: string | null, offset: number): Promise<ExplorePage> => must(await loadExploreGroups(query, offset, EXPLORE_PAGE_SIZE, client));
export const useExplore = (query: string | null) =>
  usePages<ExplorePage, number>(["grupos-publicos", query], (c, offset) => loadExplorePage(c, query, offset ?? 0), (last, all) => (last.hasMore ? all.reduce((n, p) => n + p.groups.length, 0) : null));

// my groups, joining -----------------------------------------------------------------------------------------------------

export const loadGroups = async (client: Client) => must(await loadMyGroups(client));
export const useMyGroups = () => useSaved(["grupos"], loadGroups);

/** What a person may link to a reto: their habits, the ones already in a group, and whether they fit in one more group. */
export type HabitOptions = { candidates: GroupHabitCandidate[]; linkedIds: string[]; canCreate: boolean };
export async function loadHabitOptions(client: Client, userId: string): Promise<HabitOptions> {
  const [groups, candidates] = await Promise.all([loadGroups(client), loadHabitCandidates(userId, client as never)]);
  if (!candidates.ok) throw new Error(candidates.error);
  return { candidates: candidates.data, linkedIds: [...linkedHabitIds(groups)], canCreate: canCreateGroup(groups) };
}
export const useHabitOptions = () => useSaved(["grupos-habitos"], loadHabitOptions);

/** A public group before joining: `member` opens the group itself; a null preview is private, archived or missing. */
export type PublicView = { member: boolean; preview: GroupPublicPreview | null };
export async function loadPublicView(client: Client, id: string): Promise<PublicView> {
  if (await loadDetail(client, id)) return { member: true, preview: null };
  return { member: false, preview: mustOrGone(await loadPublicPreview(id, client)) };
}

export type Invite = { kind: "blocked" } | { kind: "gone" } | { kind: "found"; preview: GroupInvitePreview; memberGroupId: string | null; fine: { amount: number; purpose: string } | null };
/** The invitation behind a code. The server looks it up (it counts wrong codes); a code of another shape is not sent. */
export async function loadInvite(client: Client, typed: string, fetcher: typeof fetch = fetch): Promise<Invite> {
  const code = normalizeInviteCode(typed);
  if (code === null) return { kind: "gone" };
  const token = (await client.auth.getSession()).data.session?.access_token;
  const res = await fetcher(`${env().apiUrl}/api/m/group-invite?code=${code}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 429) return { kind: "blocked" };
  if (!res.ok) throw new Error(`group-invite ${res.status}`);
  const { invite } = (await res.json()) as { invite: Omit<Extract<Invite, { kind: "found" }>, "kind"> | null };
  return invite ? { kind: "found", ...invite } : { kind: "gone" };
}

// clock ------------------------------------------------------------------------------------------------------------------

/** The time, moving every minute: the 24-hour votes and the open proposals close on their own. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Several reads as the one status of a `Screen`: the data is the first one's; it says "sin conexión" if any failed. */
export function together<T>(first: Saved<T>, ...rest: Pick<Saved<unknown>, "failed" | "refreshing" | "refresh">[]): Saved<T> {
  const all = [first, ...rest];
  return { ...first, failed: all.some((s) => s.failed), refreshing: all.some((s) => s.refreshing), refresh: async () => void (await Promise.all(all.map((s) => s.refresh()))) };
}
