import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { acceptedLine, applyDebtPaid, canMarkPaid, CONFIRM, debtStatusText, debtWeekLine, participationLine, prepareProposal, proposalExpired, RULE_LINE, UPDATE_TIMEOUT_MS, voteStatus } from "@/components/groups/fund/fund-logic";
import { formatCLP } from "@/domain/ledger";
import { dayMonthLabel } from "@/lib/challenge-view";
import type { GroupResult, GroupRole } from "@/lib/groups-contract";
import { FINE_LIMITS, type GroupFineActive, type GroupFineProposal, type GroupFineState, type GroupFund, type GroupFundDebt } from "@/lib/groups-fines-contract";
import { useAction } from "../api/use-action";
import { useSession } from "../auth/session";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, ConfirmSheet, FieldNote, Input, SectionHeader, Sheet, TextButton, Txt } from "../ui";
import { FINES } from "./data";
import { LoadFailed } from "../habits/LoadFailed";
import { Mono, PersonLink, Rows } from "./parts";

const HALF = { flex: 1, paddingHorizontal: 8 };

/** After joining a group with a fine, asked once. "Ahora no" binds nothing. */
export function JoinFineQuestion({ groupId, fine }: { groupId: string; fine: Pick<GroupFineActive, "amount" | "purpose"> }) {
  const save = useAction();
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <Card pad>
      <Txt>{`Este grupo tiene una multa de ${formatCLP(fine.amount)} por cada semana que no cumplas. Va al fondo: ${fine.purpose}. Solo aplica si la aceptas.`}</Txt>
      <Txt v="small" color="muted">{RULE_LINE}</Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Aceptar multa" style={HALF} pending={save.pending} onPress={() => void save.run(() => FINES.acceptActive(groupId), { success: () => setClosed(true) })} />
        <Button label="Ahora no" variant="secondary" style={HALF} disabled={save.pending} onPress={() => setClosed(true)} />
      </View>
      <FieldNote error={save.error} />
    </Card>
  );
}

function VoteCard({ proposal, canVote, pending, error, now, onVote }: { proposal: GroupFineProposal; canVote: boolean; pending: boolean; error: string | null; now: number; onVote: (accept: boolean) => void }) {
  const { colors } = useTheme();
  const [changing, setChanging] = useState(false);
  const status = voteStatus(proposal.myVote);
  const vote = (accept: boolean) => {
    onVote(accept);
    setChanging(false);
  };
  return (
    <Card pad>
      <View style={{ gap: 4 }}>
        <Txt v="bodyMedium">{proposal.proposedByName} propone una multa de <Mono>{formatCLP(proposal.amount)}</Mono> por semana incumplida</Txt>
        <Txt v="small" color="muted">{`Fondo: ${proposal.purpose}`}</Txt>
        <Txt v="monoSmall">{acceptedLine(proposal)}</Txt>
      </View>
      {proposalExpired(proposal, now) ? <Txt v="bodyMedium">La votación terminó.</Txt> : !canVote ? (status ? <Txt v="bodyMedium">{status}</Txt> : null) : status === null || changing ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="Aceptar" style={HALF} disabled={pending} onPress={() => vote(true)} />
          <Button label="No participar" variant="secondary" style={HALF} disabled={pending} onPress={() => vote(false)} />
        </View>
      ) : (
        <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }}>
          {proposal.myVote ? <PhosphorIcon name="check" color={colors.ink} /> : null}
          <Txt v="bodyMedium" style={{ flex: 1 }}>{status}</Txt>
          <TextButton label="Cambiar" disabled={pending} onPress={() => setChanging(true)} />
        </View>
      )}
      <FieldNote error={error} />
    </Card>
  );
}

function ActiveFineCard({ active, live, admin, pending, error, onAccept, onAsk }: { active: GroupFineActive; live: boolean; admin: boolean; pending: boolean; error: string | null; onAccept: () => void; onAsk: (c: keyof typeof CONFIRM) => void }) {
  const ending = active.endsOn !== null;
  return (
    <Card pad>
      <View style={{ gap: 4 }}>
        <Txt v="bodyMedium">Multa activa: <Mono>{formatCLP(active.amount)}</Mono> por semana incumplida</Txt>
        <Txt v="small" color="muted">{`Fondo: ${active.purpose}`}</Txt>
        <Txt v="small">Participan <Mono>{active.boundCount}</Mono></Txt>
        <Txt v="smallMedium">{participationLine(active)}</Txt>
        {active.endsOn ? <Txt v="small" color="muted">{`La multa termina el lunes ${dayMonthLabel(active.endsOn)}.`}</Txt> : null}
      </View>
      {live && !active.iAmBound && !ending ? <Button label="Sumarme desde el próximo lunes" disabled={pending} onPress={onAccept} /> : null}
      {live && active.iAmBound && active.myBoundUntil === null ? <Button label="Dejar de participar" variant="secondary" disabled={pending} onPress={() => onAsk("stepOut")} /> : null}
      {admin && !ending ? <Button label="Terminar multa" variant="danger" disabled={pending} onPress={() => onAsk("end")} /> : null}
      <FieldNote error={error} />
    </Card>
  );
}

function ProposalSheet({ singleAdmin, pending, error, onClose, onSubmit }: { singleAdmin: boolean; pending: boolean; error: string | null; onClose: () => void; onSubmit: (amount: number, purpose: string) => void }) {
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = () => {
    const r = prepareProposal({ amount, purpose });
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.amount, r.purpose);
  };
  return (
    <Sheet open title="Proponer multa" onClose={onClose}>
      <Input label="Monto por semana incumplida (CLP)" prefix="$" mono value={amount} onChangeText={setAmount} inputMode="numeric" maxLength={9} editable={!pending} />
      <Input label="¿Para qué es el fondo?" placeholder="Asado de fin de mes" value={purpose} onChangeText={setPurpose} maxLength={FINE_LIMITS.purposeMax} editable={!pending} />
      <Txt v="small" color="muted">Se activa si acepta al menos la mitad del grupo en 7 días. Solo obliga a quienes acepten.</Txt>
      <Txt v="small" color="muted">{RULE_LINE}</Txt>
      {singleAdmin ? <Txt v="small">Eres el único administrador: nadie podrá rechazar tus fotos.</Txt> : null}
      <FieldNote error={local ?? error} />
      <Button label="Proponer" pending={pending} onPress={submit} />
    </Sheet>
  );
}

function DebtRow({ debt, groupId, canMark }: { debt: GroupFundDebt; groupId: string; canMark: boolean }) {
  const { colors } = useTheme();
  const save = useAction();
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? "";
  const paid = debt.paidAt !== null;
  const toggle = () =>
    save.run(() => FINES.setDebtPaid(debt.debtId, !paid), {
      success: () => void client.setQueryData<GroupFund>([userId, "grupo", groupId, "fondo"], (f) => f && applyDebtPaid(f, debt.debtId, !paid)),
    });
  return (
    <>
      <PersonLink person={debt} you={debt.mine} detail={debtWeekLine(debt)} />
      <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <PhosphorIcon name={paid ? "check" : "clock"} size={16} color={colors.ink} />
        <Txt v="smallMedium" style={{ flex: 1 }}>{debtStatusText(debt)}</Txt>
        {canMark ? <Button small variant="secondary" label={paid ? "Desmarcar" : "Marcar como pagada"} pending={save.pending} onPress={() => void toggle()} /> : null}
      </View>
      <FieldNote error={save.error} />
    </>
  );
}

function FundTotals({ totals }: { totals: GroupFund["totals"] }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {([["Registrado", totals.registered], ["Pagado", totals.paid], ["Pendiente", totals.pending]] as const).map(([label, value]) => (
        <View key={label} accessible style={{ flexGrow: 1, gap: 4, borderRadius: radius.md, backgroundColor: colors.field, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Txt v="small" color="muted">{label}</Txt>
          <Txt v="mono">{formatCLP(value)}</Txt>
        </View>
      ))}
    </View>
  );
}

/**
 * "Fondo": the proposal in votation, the fine in force and the fund. A null `state` or `fund` is a failed read (never a $0).
 * After the server accepts something about the fine, its cards give way to "Actualizando…" until the fresh data is here, so
 * nobody presses a control of a state that no longer holds. An archived group is read-only, except for marking a payment.
 */
export function FundSection({ groupId, state, fund, role, archived, myUserId, now, onRetry }: { groupId: string; state: GroupFineState | null; fund: GroupFund | null; role: GroupRole; archived: boolean; myUserId: string; now: number; onRetry: () => void }) {
  const client = useQueryClient();
  const save = useAction();
  const [slot, setSlot] = useState<"vote" | "active" | "propose">("vote");
  const [updating, setUpdating] = useState(false);
  const [confirm, setConfirm] = useState<keyof typeof CONFIRM | null>(null);
  const [proposing, setProposing] = useState(false);
  const live = !archived;
  const admin = live && role === "admin";
  const errorOf = (s: typeof slot) => (slot === s ? save.error : null);

  const run = (where: typeof slot, call: () => Promise<GroupResult<unknown>>) => {
    setSlot(where);
    return save.run(call, {
      refresh: false,
      success: () => {
        setConfirm(null);
        setProposing(false);
        setUpdating(true);
        void Promise.race([client.invalidateQueries(), new Promise((r) => setTimeout(r, UPDATE_TIMEOUT_MS))]).finally(() => setUpdating(false));
      },
    });
  };
  const ask = (c: keyof typeof CONFIRM) => {
    save.setError(null);
    setConfirm(c);
  };
  const active = state?.active ?? null;
  const proposal = state?.proposal ?? null;
  const showFund = fund !== null && (active !== null || fund.totals.registered > 0 || fund.debts.length > 0);

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader label="Fondo" />
      {state === null ? <LoadFailed onRetry={onRetry} /> : updating ? <Card pad><Txt color="muted" accessibilityLiveRegion="polite" style={{ minHeight: 48 }}>Actualizando…</Txt></Card> : (
        <>
          {proposal ? <VoteCard proposal={proposal} canVote={live} pending={save.pending} error={errorOf("vote")} now={now} onVote={(accept) => void run("vote", () => FINES.vote(proposal.id, accept))} /> : null}
          {active ? <ActiveFineCard active={active} live={live} admin={admin} pending={save.pending} error={confirm ? null : errorOf("active")} onAccept={() => void run("active", () => FINES.acceptActive(groupId))} onAsk={ask} /> : null}
          {!active && !proposal ? <Card pad><Txt>Este grupo no tiene multa.</Txt></Card> : null}
          {admin && !proposal ? (
            <Button
              variant="secondary"
              label={active ? "Proponer cambio" : "Proponer multa"}
              disabled={save.pending}
              onPress={() => {
                save.setError(null);
                setProposing(true);
              }}
            />
          ) : null}
        </>
      )}

      {fund === null ? <LoadFailed onRetry={onRetry} /> : showFund ? (
        <>
          <FundTotals totals={fund.totals} />
          {fund.people.length > 0 ? (
            <>
              <SectionHeader label="Quién debe" />
              <Rows items={fund.people} id={(p) => p.userId}>
                {(p) => <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><PersonLink person={p} /><Txt v="small">Debe <Mono>{formatCLP(p.pending)}</Mono></Txt></View>}
              </Rows>
            </>
          ) : null}
          {fund.debts.length > 0 ? (
            <>
              <SectionHeader label="Deudas" />
              <Rows items={fund.debts} id={(d) => d.debtId}>
                {(d) => <DebtRow debt={d} groupId={groupId} canMark={canMarkPaid({ role, archived, debt: d, myUserId, singleAdmin: state?.singleAdmin ?? false })} />}
              </Rows>
            </>
          ) : null}
        </>
      ) : null}
      {showFund || proposal || active ? <Txt v="small" color="muted">{RULE_LINE}</Txt> : null}

      {proposing && admin && state ? (
        <ProposalSheet singleAdmin={state.singleAdmin} pending={save.pending} error={errorOf("propose")} onClose={() => (save.pending ? undefined : setProposing(false))} onSubmit={(amount, purpose) => void run("propose", () => FINES.propose(groupId, amount, purpose))} />
      ) : null}
      {confirm ? (
        <ConfirmSheet open title={CONFIRM[confirm].title} body={CONFIRM[confirm].message} confirm={CONFIRM[confirm].title} error={errorOf("active")} onClose={() => (save.pending ? undefined : setConfirm(null))} onConfirm={() => run("active", () => (confirm === "end" ? FINES.end(groupId) : FINES.stepOut(groupId)))} />
      ) : null}
    </View>
  );
}
