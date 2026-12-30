import { CaretLeft, Check, Clock } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { Pill } from "@/components/ChallengeCard";
import { DebtButton } from "@/components/DebtButton";
import { GroupFundsSection } from "@/components/debts/GroupFundsSection";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { formatCLP, netBalances } from "@/domain/ledger";
import { createServerClient } from "@/lib/supabase/server";
import { loadMyFundDebts } from "@/lib/groups-fines-data";
import { getSessionUser } from "@/lib/viewer";
import { ledgerOf, loadDebtRows, loadDebtsView } from "./deudas-data";
import { fundDebtsForSection } from "./fund-debts";

export const metadata: Metadata = { title: "Deudas" };

export default async function DeudasPage() {
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");

  // The fund read is independent of the pairwise debts: same parallel load. It never touches the balance below.
  const [debts, fundRes] = await Promise.all([loadDebtRows(supabase), loadMyFundDebts()]);
  const fundDebts = fundDebtsForSection(fundRes);
  const ledger = ledgerOf(debts);
  const balances = netBalances(ledger, user.id);
  const { totalLine, friends, history } = await loadDebtsView(supabase, user.id, debts, balances);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href="/perfil" className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        Perfil
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">Deudas</h1>

      <Card accent className="flex flex-col gap-1 p-4 pl-[19px]">
        <p className="text-small text-muted">Saldo neto</p>
        <p className="text-title font-semibold text-ink">{totalLine}</p>
        <p className="text-small text-muted">La app solo registra deudas. El pago se hace fuera de la app.</p>
      </Card>

      <GroupFundsSection data={fundDebts} />

      {friends.length === 0 ? (
        <Card className="p-4">
          <p className="text-body text-muted">Aún no tienes deudas. Aparecen cuando alguien no cumple un reto.</p>
        </Card>
      ) : (
        <>
          <SectionHeader label="Por amigo" />
          <Card className="flex flex-col px-4 py-1">
            {friends.map((f, i) => {
              return (
                <div key={f.id} className={`flex flex-col gap-3 py-3 ${i > 0 ? "border-t border-line" : ""}`}>
                  <div className="flex items-center gap-3">
                    <Avatar
                      name={f.fullName}
                      src={f.src}
                      preset={f.preset}
                      deleted={f.deleted}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                      <p className="text-body font-medium text-ink">{f.title}</p>
                      <p className="text-small text-muted">{f.sub}</p>
                    </div>
                  </div>
                  {f.payable ? <DebtButton debtIds={[f.payable]} paid label="Marcar como pagada" /> : null}
                </div>
              );
            })}
          </Card>

          <SectionHeader label="Historial" />
          <Card className="flex flex-col px-4 py-1">
            {history.map((d, i) => {
              return (
                <div key={d.id} className={`flex flex-col gap-2 py-3 ${i > 0 ? "border-t border-line" : ""}`}>
                  <div className="flex items-center gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                      <p className="text-body text-ink">
                        {d.who} → {d.to}
                      </p>
                      <p className="text-small text-muted">{d.reason}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <p className="font-mono text-[15px] font-medium text-ink">{formatCLP(d.amount)}</p>
                      {d.paid ? (
                        <Pill icon={<Check size={14} weight="light" aria-hidden />}>Pagada</Pill>
                      ) : (
                        <Pill icon={<Clock size={14} weight="light" aria-hidden />}>Pendiente</Pill>
                      )}
                    </div>
                  </div>
                  {d.action === "unmark" ? (
                    <DebtButton debtIds={[d.id]} paid={false} label="Desmarcar como pagada" variant="ghost" />
                  ) : null}
                  {d.action === "mark" ? (
                    <DebtButton debtIds={[d.id]} paid label="Marcar como pagada" />
                  ) : null}
                </div>
              );
            })}
          </Card>
        </>
      )}
    </main>
  );
}
