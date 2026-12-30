import { ledgerOf, loadDebtRows, loadDebtsView } from "@/app/(app)/deudas/deudas-data";
import { loadChallengeEdit } from "@/app/(app)/retos/[id]/editar/editar-data";
import { loadChallengeDetail } from "@/app/(app)/retos/[id]/reto-data";
import { loadNewChallenge } from "@/app/(app)/retos/nuevo/nuevo-data";
import { loadPractice } from "@/app/(app)/retos/practica/practica-data";
import { loadRetos } from "@/app/(app)/retos/retos-data";
import { netBalances } from "@/domain/ledger";
import { loadMyFundDebts } from "@/lib/groups-fines-data";
import { signProofUrls } from "@/lib/sign-proofs";
import type { Client } from "../data/use-saved";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The web's own loaders, strict: a failed read throws and the saved copy stays. */
export const retos = (client: Client, userId: string) => loadRetos(client, userId, true);
export const practica = (client: Client, userId: string) => loadPractice(client, userId, true);
export const nuevo = (client: Client, userId: string) => loadNewChallenge(client, userId, true);
export const editar = (id: string) => async (client: Client, userId: string) => (UUID.test(id) ? loadChallengeEdit(client, userId, id, true) : null);

/** The detail with its proof photos already signed by this phone's client. */
export const reto = (id: string) => async (client: Client, userId: string) => {
  const d = UUID.test(id) ? await loadChallengeDetail(client, userId, id, true) : null;
  if (!d || d.state === "list") return d;
  const urls = await signProofUrls(client, d.photos.flatMap((p) => p.path ?? []));
  return { ...d, photos: d.photos.map((p) => ({ ...p, url: (p.path && urls[p.path]) || null })) };
};
export type Detail = Extract<NonNullable<Awaited<ReturnType<ReturnType<typeof reto>>>>, { state: "open" }>;

/** Deudas. `funds` is null when only that read failed: its section says so, never a $0. */
export async function deudas(client: Client, userId: string) {
  const [debts, funds] = await Promise.all([loadDebtRows(client), loadMyFundDebts(client)]);
  return { ...(await loadDebtsView(client, userId, debts, netBalances(ledgerOf(debts), userId), true)), funds: funds.ok ? funds.data : null };
}
