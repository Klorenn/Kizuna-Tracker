import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { GroupBoardRow, GroupDetail, GroupRetoEntry, GroupWallItem } from "@/lib/groups-contract";
import type { GroupFineState } from "@/lib/groups-fines-contract";
import { createQueryClient } from "../data/query-client";

/** Fixtures and frame of this folder's render tests. `saved`: what each read of the phone holds, by key. */
export const ME = "u1";
export const G1 = "11111111-1111-4111-8111-111111111111"; // the loaders answer 404 to anything that is not a uuid
export function renderSaved(ui: ReactElement, saved: [key: readonly unknown[], data: unknown][] = []) {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false, gcTime: 0 } });
  for (const [key, data] of saved) client.setQueryData([ME, ...key], data);
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>,
  );
}

export const reto: GroupRetoEntry = { id: "r1", kind: "marca", name: "Ir al gym", icon: "barbell", targetPerWeek: 3, requiresPhoto: true, approvalsNeeded: 2, sortOrder: 0, next: null, archivesFrom: null };
export const detail: GroupDetail = {
  id: G1, name: "Los fuertes", icon: "barbell", color: "salvia", description: null, commitment: { name: "Ir al gym", icon: "barbell", targetPerWeek: 3, requiresPhoto: true },
  pendingCommitment: null, role: "admin", myHabitId: "h1", streak: 2, memberCount: 2, archived: false, retos: [reto], pendingLinks: [], visibility: "private",
};
const person = (userId: string, displayName: string) => ({ userId, displayName, username: displayName.toLowerCase(), avatarPath: null, avatarPreset: null });
export const board: GroupBoardRow[] = [
  { ...person(ME, "Pau"), role: "admin", joinedOn: "2026-12-01", counts: true, done: 1, target: 3, retoId: "r1", kind: "marca" },
  { ...person("u2", "Ana"), role: "member", joinedOn: "2026-12-01", counts: true, done: 3, target: 3, retoId: "r1", kind: "marca" },
];
export const wallItem = (n: number, extra: Partial<GroupWallItem> = {}): GroupWallItem => ({
  ...person("u2", "Ana"), checkinId: `c${n}`, localDate: "2026-12-20", photoPath: `u2/c${n}.jpg`, createdAt: new Date().toISOString(), retoId: "r1", kind: "marca",
  amount: null, unit: null, oCount: 1, xCount: 0, myVote: null, approvalsNeeded: 2, photoCounts: false, ...extra,
});
export const noFine: GroupFineState = { active: null, proposal: null, singleAdmin: true };
export const noFund = { totals: { registered: 0, paid: 0, pending: 0 }, people: [], debts: [] };
