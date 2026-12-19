/**
 * Groups: the types shared by the data layer, the server actions and the views.
 * Types and constants only. Do not add logic here.
 */

import type { QuantityConfig } from "@/domain/quantity";

export const GROUP_LIMITS = {
  members: 50,
  groupsPerPerson: 10,
  admins: 3,
  invites: 5,
  retos: 5,
  nameMin: 3,
  nameMax: 40,
  descriptionMax: 140,
  commitmentMax: 40,
  targetMin: 1,
  targetMax: 7,
} as const;

export type GroupRole = "admin" | "member";

export type GroupVisibility = "private" | "public";

/** A local calendar date, "YYYY-MM-DD". */
export type GroupDate = string;

export type GroupCommitment = {
  name: string;
  /** A habit icon key. */
  icon: string;
  targetPerWeek: number;
  requiresPhoto: boolean;
};

export type GroupRetoKind = "marca" | "cantidad";

export type GroupRetoMarca = {
  kind: "marca";
  name: string;
  icon: string;
  targetPerWeek: number;
  requiresPhoto: boolean;
  /** Other members who must mark O before a photo counts. Meaningful when requiresPhoto. */
  approvalsNeeded?: number;
};

export type GroupRetoCantidad = {
  kind: "cantidad";
  name: string;
  icon: string;
  quantity: QuantityConfig;
};

export type GroupReto = GroupRetoMarca | GroupRetoCantidad;

export type GroupRetoNext = GroupReto & { effectiveFrom: GroupDate };

/** A live reto as the list and detail loaders return it. */
export type GroupRetoEntry = GroupReto & {
  id: string;
  sortOrder: number;
  next: GroupRetoNext | null;
  /** Monday the archive takes effect. Null while the reto stays after Monday. */
  archivesFrom?: GroupDate | null;
};

export type GroupSummary = {
  id: string;
  name: string;
  /** A habit icon key. */
  icon: string;
  /** A habit colour key. */
  color: string;
  role: GroupRole;
  memberCount: number;
  commitment: GroupCommitment;
  /** The caller's first linked habit in this group. */
  myHabitId: string | null;
  /** Every live linked habit of the caller in this group. */
  myHabitIds: string[];
  myDone: number;
  /** False until the caller's first counted week starts. */
  myCounts: boolean;
  compliedCount: number;
  countedCount: number;
  streak: number;
  archived: boolean;
  retos: GroupRetoEntry[];
  alDiaCount: number;
};

export type GroupDetail = {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  commitment: GroupCommitment;
  pendingCommitment: (GroupCommitment & { effectiveFrom: GroupDate }) | null;
  role: GroupRole;
  myHabitId: string | null;
  streak: number;
  memberCount: number;
  archived: boolean;
  retos: GroupRetoEntry[];
  pendingLinks: string[];
  visibility: GroupVisibility;
};

export type GroupPublicPreview = {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  retos: GroupRetoEntry[];
  memberCount: number;
  full: boolean;
};

export type GroupPerson = {
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  avatarPreset: number | null;
};

export type GroupBoardRow = GroupPerson & {
  role: GroupRole;
  joinedOn: GroupDate;
  counts: boolean;
  done: number;
  target: number;
  retoId: string;
  kind: GroupRetoKind;
};

export type GroupWallItem = GroupPerson & {
  checkinId: string;
  localDate: GroupDate;
  photoPath: string | null;
  createdAt: string;
  retoId: string;
  kind: GroupRetoKind;
  amount: number | null;
  unit: string | null;
  oCount: number;
  xCount: number;
  myVote: "o" | "x" | null;
  approvalsNeeded: number | null;
  photoCounts: boolean;
};

export type GroupWallCursor = { before: string; beforeId: string };

export type GroupWallPage = { items: GroupWallItem[]; next: GroupWallCursor | null };

export type GroupWeekReto = {
  retoId: string | null;
  kind: GroupRetoKind;
  name: string;
  icon: string | null;
  targetPerWeek: number | null;
  requiresPhoto: boolean | null;
  quantityUnit: string | null;
  quantityTarget: number | null;
};

export type GroupWeek = {
  weekStart: GroupDate;
  targetPerWeek: number;
  requiresPhoto: boolean;
  membersCounted: number;
  membersComplied: number;
  /** Null when the caller was not counted that week. */
  myComplied: boolean | null;
  retos: GroupWeekReto[];
};

export type GroupWeekRowReto = {
  retoId: string;
  kind: GroupRetoKind;
  name: string;
  linked: boolean;
  done: number;
  target: number;
  complied: boolean;
};

export type GroupWeekRow = GroupPerson & {
  done: number;
  target: number;
  complied: boolean;
  retos: GroupWeekRowReto[];
};

export type GroupInvitePreview = {
  name: string;
  icon: string;
  color: string;
  commitment: GroupCommitment;
  memberCount: number;
  full: boolean;
  retos: GroupRetoEntry[];
};

/** How the person takes part: a new habit copied from the reto, or one of theirs. */
export type GroupHabitChoice = { kind: "create" } | { kind: "habit"; habitId: string };

/** One habit choice for one live reto, used when joining. */
export type GroupRetoHabitChoice = { retoId: string; habit: GroupHabitChoice };

export type GroupDraft = {
  name: string;
  icon: string;
  color: string;
  description: string;
  reto: GroupReto;
  habit: GroupHabitChoice;
  /** New groups are private unless the person picks Público. */
  visibility?: GroupVisibility;
};

export type GroupLoaded<T> = { ok: true; data: T } | { ok: false; error: string; notFound?: true };

export type GroupResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Server actions as the views receive them (passed down as props by the pages). */
export type GroupActions = {
  create: (draft: GroupDraft) => Promise<GroupResult<{ id: string }>>;
  update: (
    groupId: string,
    fields: { name: string; icon: string; color: string; description: string },
  ) => Promise<GroupResult>;
  setCommitment: (
    groupId: string,
    commitment: GroupCommitment,
  ) => Promise<GroupResult<{ effectiveFrom: GroupDate }>>;
  archive: (groupId: string) => Promise<GroupResult>;
  createInvite: (groupId: string) => Promise<GroupResult<{ code: string; url: string }>>;
  join: (code: string, links: GroupRetoHabitChoice[]) => Promise<GroupResult<{ id: string }>>;
  leave: (groupId: string) => Promise<GroupResult>;
  removeMember: (groupId: string, userId: string) => Promise<GroupResult>;
  setAdmin: (groupId: string, userId: string, admin: boolean) => Promise<GroupResult>;
  loadMoreWall: (groupId: string, cursor: GroupWallCursor) => Promise<GroupResult<GroupWallPage>>;
  loadWeek: (groupId: string, weekStart: GroupDate) => Promise<GroupResult<GroupWeekRow[]>>;
  addReto: (groupId: string, reto: GroupReto) => Promise<GroupResult<{ id: string }>>;
  setReto: (groupId: string, retoId: string, reto: GroupReto) => Promise<GroupResult<{ effectiveFrom: GroupDate }>>;
  archiveReto: (groupId: string, retoId: string) => Promise<GroupResult<{ effectiveFrom: GroupDate }>>;
  linkReto: (groupId: string, retoId: string, habit: GroupHabitChoice) => Promise<GroupResult>;
  setVisibility: (groupId: string, visibility: GroupVisibility) => Promise<GroupResult>;
  joinPublic: (groupId: string, links: GroupRetoHabitChoice[]) => Promise<GroupResult<{ id: string }>>;
  loadMoreExplore: (
    query: string | null,
    offset: number,
  ) => Promise<GroupResult<{ groups: GroupPublicPreview[]; hasMore: boolean }>>;
  votePhoto: (groupId: string, checkinId: string, vote: "o" | "x") => Promise<GroupResult>;
};
