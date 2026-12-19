"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createHabit } from "@/app/(app)/habitos/actions";
import { habitDraftFromReto } from "@/domain/group-habits";
import {
  INVALID_GROUP_COPY,
  inviteUrlPath,
  isInviteCodeShape,
  normalizeInviteCode,
  isLocalDate,
  isUuid,
  validateCommitment,
  validateGroupDraft,
  validateGroupFields,
  validateHabitChoice,
  validateReto,
  validateRetoHabitChoices,
} from "@/domain/groups";
import type {
  GroupActions,
  GroupCommitment,
  GroupDate,
  GroupHabitChoice,
  GroupLoaded,
  GroupResult,
  GroupReto,
  GroupRetoEntry,
  GroupRetoHabitChoice,
  GroupVisibility,
  GroupWallCursor,
} from "@/lib/groups-contract";
import { GROUP_GENERIC_COPY, groupErrorCopy } from "@/lib/groups-copy";
import { TOO_MANY_COPY } from "@/domain/group-invite";
import { EXPLORE_PAGE_SIZE, WALL_PAGE_SIZE, loadExploreGroups, loadGroupDetail, loadGroupWall, loadGroupWeek, loadPublicPreview } from "@/lib/groups-data";
import { JOIN_LIMIT, joinInviteKey, lookupInvite } from "@/lib/groups-invite-server";
import * as rpc from "@/lib/groups-rpc";
import type { GroupsClient, RpcAnswer } from "@/lib/groups-rpc";
import { requireUser } from "@/lib/require-user";
import { siteOrigin } from "@/lib/site-url";

/**
 * Server actions of Grupos (one per member of `GroupActions`). Every action: requireUser() first, then server-side
 * validation of every argument, then the RPC with the caller's own session (never the service role), then the database's
 * error codes mapped to Spanish copy. Raw database text is never returned or logged.
 */

const NOT_FOUND = "No encontramos ese grupo.";
const LINK_GONE = "Este enlace ya no sirve. Pide uno nuevo.";
const HABIT_CHOICE_COPY = "Elige uno de tus hábitos.";

const fail = (error: string) => ({ ok: false as const, error });

type Authed = Extract<Awaited<ReturnType<typeof requireUser>>, { ok: true }>;
type CreatedHabit = { id: string; name: string };

function habitIdsOfGroup(g: { my_habit_id?: unknown; my_habit_ids?: unknown }): string[] {
  if (Array.isArray(g.my_habit_ids)) return g.my_habit_ids.filter((id): id is string => typeof id === "string");
  return typeof g.my_habit_id === "string" ? [g.my_habit_id] : [];
}

async function removeCreated(auth: Authed, created: CreatedHabit[]): Promise<boolean> {
  let allRemoved = true;
  for (const habit of created) {
    let removedOk = false;
    try {
      const { data: removed, error: removeError } = await auth.supabase
        .from("habits")
        .delete()
        .eq("id", habit.id)
        .eq("user_id", auth.userId)
        .select("id");
      removedOk = !removeError && !!removed && removed.length > 0;
    } catch {
      removedOk = false;
    }
    if (!removedOk) allRemoved = false;
  }
  if (created.length > 0) revalidatePath("/");
  return allRemoved;
}

function createdCopy(created: CreatedHabit[]): string {
  if (created.length === 1) return `Creamos «${created[0].name}» en tus hábitos`;
  return `Creamos ${created.map((h) => `«${h.name}»`).join(" y ")} en tus hábitos`;
}

/**
 * Creates each "Crear" habit, then runs the RPC. Not atomic by design. When the RPC fails after this call created habits,
 * the outcome is re-read BEFORE judging: a membership that links those habits is a success; otherwise only the habits this
 * call created are removed, once per created habit. A habit the person chose is never touched.
 */
async function enter(
  auth: Authed,
  choices: { choice: GroupHabitChoice; reto: GroupReto }[],
  color: string,
  link: (habitIds: string[]) => Promise<RpcAnswer<string | null>>,
  nullCopy: string = GROUP_GENERIC_COPY,
): Promise<GroupResult<{ id: string }>> {
  const created: CreatedHabit[] = [];
  const habitIds: string[] = [];

  for (const { choice, reto } of choices) {
    if (choice.kind === "habit") {
      habitIds.push(choice.habitId);
      continue;
    }
    const draft = habitDraftFromReto(reto, color);
    let made: Awaited<ReturnType<typeof createHabit>>;
    try {
      made = await createHabit(draft);
    } catch {
      await removeCreated(auth, created);
      return fail(GROUP_GENERIC_COPY);
    }
    if (!made.ok) {
      await removeCreated(auth, created);
      return fail(made.error);
    }
    created.push({ id: made.id, name: draft.name.trim() });
    habitIds.push(made.id);
  }

  if (created.length === 0) {
    try {
      const r = await link(habitIds);
      if (r.error) return fail(groupErrorCopy(r.error.message));
      if (r.data === null) return fail(nullCopy);
      return isUuid(r.data) ? { ok: true, data: { id: r.data } } : fail(GROUP_GENERIC_COPY);
    } catch {
      return fail(GROUP_GENERIC_COPY);
    }
  }

  let reason = GROUP_GENERIC_COPY;
  try {
    const r = await link(habitIds);
    if (!r.error && isUuid(r.data)) return { ok: true, data: { id: r.data } };
    if (r.error) reason = groupErrorCopy(r.error.message);
    else if (r.data === null) reason = nullCopy;
  } catch {
    // keep the generic reason
  }

  let again: Awaited<ReturnType<typeof rpc.myGroups>> | null = null;
  try {
    again = await rpc.myGroups(auth.supabase);
  } catch {
    again = null;
  }
  const named = createdCopy(created);
  if (!again || again.error || !Array.isArray(again.data)) {
    return fail(`No pudimos confirmar el grupo. ${named}; revisa Grupos antes de reintentar.`);
  }
  const linked = again.data.find((g) => {
    if (!g || !isUuid(g.id)) return false;
    const ids = habitIdsOfGroup(g);
    return created.every((h) => ids.includes(h.id));
  });
  if (linked) return { ok: true, data: { id: linked.id } };

  const removedOk = await removeCreated(auth, created);
  if (!removedOk) return fail(`${reason} ${named}; puedes ${created.length === 1 ? "archivarlo" : "archivarlos"}.`);
  return fail(reason);
}

// actions ---------------------------------------------------------------------------------------------------------------

export async function create(draft: Parameters<GroupActions["create"]>[0]): ReturnType<GroupActions["create"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  const valid = validateGroupDraft(draft);
  if (!valid.ok) return valid;
  const d = valid.draft;

  const made = await enter(auth, [{ choice: d.habit, reto: d.reto }], d.color, (habitIds) =>
    rpc.createGroup(auth.supabase, {
      name: d.name,
      icon: d.icon,
      color: d.color,
      description: d.description === "" ? null : d.description,
      reto: d.reto,
      habitId: habitIds[0],
    }),
  );
  if (!made.ok) return made;
  if (d.visibility === "public") {
    // The group already exists. A failed switch leaves it private; the admin can change that from Miembros.
    try {
      await rpc.setGroupVisibility(auth.supabase, made.data.id, "public");
    } catch {
      // keep the created group
    }
  }
  // a new habit was created through createHabit, which already revalidated Hoy; linking one of theirs changes Hoy here
  revalidatePath("/grupos");
  revalidatePath("/grupos/explorar");
  revalidatePath(`/grupos/${made.data.id}`);
  if (d.habit.kind === "habit") revalidatePath("/");
  return made;
}

export async function update(
  groupId: string,
  fields: Parameters<GroupActions["update"]>[1],
): ReturnType<GroupActions["update"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const valid = validateGroupFields(fields);
  if (!valid.ok) return valid;
  const f = valid.fields;
  const { error } = await rpc.updateGroup(auth.supabase, groupId, {
    name: f.name,
    icon: f.icon,
    color: f.color,
    description: f.description === "" ? null : f.description,
  });
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath("/"); // the Hoy chip shows the group's name
  return { ok: true, data: undefined };
}

export async function setCommitment(
  groupId: string,
  commitment: GroupCommitment,
): ReturnType<GroupActions["setCommitment"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const valid = validateCommitment(commitment);
  if (!valid.ok) return valid;
  const { data, error } = await rpc.setGroupCommitment(auth.supabase, groupId, valid.commitment);
  if (error) return fail(groupErrorCopy(error.message));
  if (!isLocalDate(data)) return fail(GROUP_GENERIC_COPY);
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: { effectiveFrom: data as GroupDate } };
}

export async function archive(groupId: string): ReturnType<GroupActions["archive"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const { error } = await rpc.archiveGroup(auth.supabase, groupId);
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath("/"); // an archived group's chip leaves Hoy
  return { ok: true, data: undefined };
}

export async function createInvite(groupId: string): ReturnType<GroupActions["createInvite"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const { data, error } = await rpc.createGroupInvite(auth.supabase, groupId);
  if (error) return fail(groupErrorCopy(error.message));
  // the code goes into a URL: only a code of the expected shape is ever used
  // what the database returns is used as it is or refused, never repaired
  if (!isInviteCodeShape(data)) return fail(GROUP_GENERIC_COPY);
  return { ok: true, data: { code: data, url: `${siteOrigin(await headers())}${inviteUrlPath(data)}` } };
}

export async function join(
  typedCode: string,
  links: GroupRetoHabitChoice[],
): ReturnType<GroupActions["join"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  // people type codes in any case, with or without the hyphen: the database only ever sees the canonical one
  const code = normalizeInviteCode(typedCode);
  if (code === null) return fail(LINK_GONE);
  if (
    !Array.isArray(links) ||
    links.some((l) => !l || typeof l !== "object" || (l.habit?.kind === "habit" && !l.habit.habitId))
  ) {
    return fail(HABIT_CHOICE_COPY);
  }
  const choice = validateRetoHabitChoices(links);
  if (!choice.ok) return choice;

  // the preview is the only place a non-member sees the live retos: read it, never trust the client for reto definitions
  const found = await lookupInvite({ code, viewerId: auth.userId, key: joinInviteKey(auth.userId), ...JOIN_LIMIT });
  if (found.kind === "blocked") return fail(TOO_MANY_COPY);
  if (found.kind === "failed") return fail(GROUP_GENERIC_COPY);
  if (found.kind === "gone") return fail(LINK_GONE);
  if (found.data.memberGroupId !== null) return fail(groupErrorCopy("already_member"));
  if (found.data.preview.full) return fail(groupErrorCopy("group_full"));

  const retos = found.data.preview.retos;
  if (choice.links.length !== retos.length) return fail(HABIT_CHOICE_COPY);
  const byId = new Map(retos.map((r: GroupRetoEntry) => [r.id, r]));
  const prepared: { choice: GroupHabitChoice; reto: GroupReto }[] = [];
  for (const link of choice.links) {
    const reto = byId.get(link.retoId);
    if (!reto) return fail(HABIT_CHOICE_COPY);
    prepared.push({ choice: link.habit, reto });
  }
  if (prepared.length !== retos.length) return fail(HABIT_CHOICE_COPY);

  const joined = await enter(
    auth,
    prepared,
    found.data.preview.color,
    (habitIds) =>
      rpc.joinGroup(
        auth.supabase,
        code,
        choice.links.map((link, i) => ({ reto_id: link.retoId, habit_id: habitIds[i] })),
      ),
    LINK_GONE,
  );
  if (!joined.ok) return joined;
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${joined.data.id}`);
  if (choice.links.some((l) => l.habit.kind === "habit")) revalidatePath("/");
  return joined;
}

export async function leave(groupId: string): ReturnType<GroupActions["leave"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const { error } = await rpc.leaveGroup(auth.supabase, groupId);
  if (error) return fail(groupErrorCopy(error.message));
  // not the page the person is on: it would render the 404 before `onLeft` navigates (the group page is fresh on its next visit)
  revalidatePath("/grupos");
  revalidatePath("/"); // the habit is unlinked: its group chip leaves Hoy
  return { ok: true, data: undefined };
}

export async function removeMember(groupId: string, userId: string): ReturnType<GroupActions["removeMember"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  if (!isUuid(userId)) return fail(GROUP_GENERIC_COPY);
  if (userId === auth.userId) return fail(groupErrorCopy("cannot_remove_self"));
  const { error } = await rpc.removeGroupMember(auth.supabase, groupId, userId);
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath("/grupos"); // the member count on the card
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: undefined };
}

export async function setAdmin(groupId: string, userId: string, admin: boolean): ReturnType<GroupActions["setAdmin"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  if (!isUuid(userId) || typeof admin !== "boolean") return fail(GROUP_GENERIC_COPY);
  const { error } = await rpc.setGroupAdmin(auth.supabase, groupId, userId, admin);
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: undefined };
}

function toResult<T>(loaded: GroupLoaded<T>): GroupResult<T> {
  return loaded.ok ? loaded : fail(loaded.error);
}

export async function loadMoreWall(groupId: string, cursor: GroupWallCursor): ReturnType<GroupActions["loadMoreWall"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const c = cursor as Partial<GroupWallCursor> | null;
  if (!c || typeof c.before !== "string" || c.before.length > 64 || Number.isNaN(Date.parse(c.before)) || !isUuid(c.beforeId)) {
    return fail(INVALID_GROUP_COPY);
  }
  return toResult(await loadGroupWall(groupId, { before: c.before, beforeId: c.beforeId }, WALL_PAGE_SIZE, auth.supabase as GroupsClient));
}

export async function loadWeek(groupId: string, weekStart: GroupDate): ReturnType<GroupActions["loadWeek"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  if (!isLocalDate(weekStart)) return fail(INVALID_GROUP_COPY);
  return toResult(await loadGroupWeek(groupId, weekStart, auth.supabase as GroupsClient));
}

// compile-time proof that the named exports satisfy GroupActions exactly (a "use server" file cannot export an object)
const groupActionsCheck = {
  create,
  update,
  setCommitment,
  archive,
  createInvite,
  join,
  leave,
  removeMember,
  setAdmin,
  loadMoreWall,
  loadWeek,
  addReto,
  setReto,
  archiveReto,
  linkReto,
  setVisibility,
  joinPublic,
  loadMoreExplore,
  votePhoto,
} satisfies GroupActions;
void groupActionsCheck;

export async function addReto(groupId: string, reto: GroupReto): ReturnType<GroupActions["addReto"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  const valid = validateReto(reto);
  if (!valid.ok) return valid;
  const { data, error } = await rpc.addGroupReto(auth.supabase, groupId, valid.reto);
  if (error) return fail(groupErrorCopy(error.message));
  if (!isUuid(data)) return fail(GROUP_GENERIC_COPY);
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: { id: data } };
}

export async function setReto(
  groupId: string,
  retoId: string,
  reto: GroupReto,
): ReturnType<GroupActions["setReto"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId) || !isUuid(retoId)) return fail(NOT_FOUND);
  const valid = validateReto(reto);
  if (!valid.ok) return valid;
  const { data, error } = await rpc.setGroupReto(auth.supabase, retoId, valid.reto);
  if (error) return fail(groupErrorCopy(error.message));
  if (!isLocalDate(data)) return fail(GROUP_GENERIC_COPY);
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: { effectiveFrom: data as GroupDate } };
}

export async function archiveReto(groupId: string, retoId: string): ReturnType<GroupActions["archiveReto"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId) || !isUuid(retoId)) return fail(NOT_FOUND);
  const { data, error } = await rpc.archiveGroupReto(auth.supabase, retoId);
  if (error) return fail(groupErrorCopy(error.message));
  if (!isLocalDate(data)) return fail(GROUP_GENERIC_COPY);
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath("/");
  return { ok: true, data: { effectiveFrom: data as GroupDate } };
}

export async function linkReto(
  groupId: string,
  retoId: string,
  habit: GroupHabitChoice,
): ReturnType<GroupActions["linkReto"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId) || !isUuid(retoId)) return fail(NOT_FOUND);
  const choice = validateHabitChoice(habit);
  if (!choice.ok) return fail(HABIT_CHOICE_COPY);

  const detail = await loadGroupDetail(groupId, auth.supabase as GroupsClient);
  if (!detail.ok) return fail(detail.error);
  const reto = detail.data.retos.find((r) => r.id === retoId);
  if (!reto) return fail(NOT_FOUND);

  const linked = await enter(auth, [{ choice: choice.habit, reto }], detail.data.color, (habitIds) =>
    rpc.linkGroupReto(auth.supabase, retoId, habitIds[0]).then((r) => ({
      data: r.error ? null : groupId,
      error: r.error,
    })),
  );
  if (!linked.ok) return linked;
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath("/");
  return { ok: true, data: undefined };
}

export async function setVisibility(
  groupId: string,
  visibility: GroupVisibility,
): ReturnType<GroupActions["setVisibility"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  if (visibility !== "private" && visibility !== "public") return fail(INVALID_GROUP_COPY);
  const { error } = await rpc.setGroupVisibility(auth.supabase, groupId, visibility);
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath("/grupos");
  revalidatePath("/grupos/explorar");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/vista`);
  return { ok: true, data: undefined };
}

export async function joinPublic(
  groupId: string,
  links: GroupRetoHabitChoice[],
): ReturnType<GroupActions["joinPublic"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId)) return fail(NOT_FOUND);
  if (
    !Array.isArray(links) ||
    links.some((l) => !l || typeof l !== "object" || (l.habit?.kind === "habit" && !l.habit.habitId))
  ) {
    return fail(HABIT_CHOICE_COPY);
  }
  const choice = validateRetoHabitChoices(links);
  if (!choice.ok) return choice;

  const found = await loadPublicPreview(groupId, auth.supabase as GroupsClient);
  if (!found.ok) return fail(found.notFound ? NOT_FOUND : found.error);
  if (found.data.full) return fail(groupErrorCopy("group_full"));

  const retos = found.data.retos;
  if (choice.links.length !== retos.length) return fail(HABIT_CHOICE_COPY);
  const byId = new Map(retos.map((r: GroupRetoEntry) => [r.id, r]));
  const prepared: { choice: GroupHabitChoice; reto: GroupReto }[] = [];
  for (const link of choice.links) {
    const reto = byId.get(link.retoId);
    if (!reto) return fail(HABIT_CHOICE_COPY);
    prepared.push({ choice: link.habit, reto });
  }
  if (prepared.length !== retos.length) return fail(HABIT_CHOICE_COPY);

  const joined = await enter(
    auth,
    prepared,
    found.data.color,
    (habitIds) =>
      rpc.joinPublicGroup(
        auth.supabase,
        groupId,
        choice.links.map((link, i) => ({ reto_id: link.retoId, habit_id: habitIds[i] })),
      ),
    NOT_FOUND,
  );
  if (!joined.ok) return joined;
  revalidatePath("/grupos");
  revalidatePath("/grupos/explorar");
  revalidatePath(`/grupos/${joined.data.id}`);
  if (choice.links.some((l) => l.habit.kind === "habit")) revalidatePath("/");
  return joined;
}

export async function loadMoreExplore(
  query: string | null,
  offset: number,
): Promise<GroupResult<{ groups: import("@/lib/groups-contract").GroupPublicPreview[]; hasMore: boolean }>> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (typeof offset !== "number" || !Number.isFinite(offset) || offset < 0 || offset > 1000) return fail(INVALID_GROUP_COPY);
  const q = typeof query === "string" ? query : null;
  if (q !== null && q.length > 40) return fail("Esa búsqueda es demasiado larga.");
  return toResult(await loadExploreGroups(q, offset, EXPLORE_PAGE_SIZE, auth.supabase as GroupsClient));
}

export async function votePhoto(
  groupId: string,
  checkinId: string,
  vote: "o" | "x",
): ReturnType<GroupActions["votePhoto"]> {
  const auth = await requireUser();
  if (!auth.ok) return fail(auth.error);
  if (!isUuid(groupId) || !isUuid(checkinId)) return fail(NOT_FOUND);
  if (vote !== "o" && vote !== "x") return fail(groupErrorCopy("invalid_vote"));
  const { error } = await rpc.voteGroupPhoto(auth.supabase, groupId, checkinId, vote);
  if (error) return fail(groupErrorCopy(error.message));
  revalidatePath("/grupos");
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath("/");
  return { ok: true, data: undefined };
}
