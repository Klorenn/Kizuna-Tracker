import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { ChallengeCardData } from "@/components/challenge-card-data";
import { defaultAcceptSelection } from "@/lib/challenge-accept";
import { stakeLabel } from "@/lib/challenge-form";
import { acceptSelectionReady, canAcceptDirectly, eligibleFor, initialItemSelection, itemSummary, toAcceptChoices, type PendingItem } from "@/lib/item-accept";
import type { CardItem } from "@/lib/retos-cards";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, Card, ConfirmSheet, FieldNote, Sheet, Txt } from "../ui";
import { AcceptOptions, ProposalHabitLines } from "./AcceptOptions";
import { useGoTo } from "./parts";

export type { ChallengeCardData, HabitChoice } from "@/components/challenge-card-data";

/** Static status label: icon + text, never color alone. */
export function Pill({ tone = "field", icon, children }: { tone?: "field" | "accent"; icon?: string; children: string }) {
  const { colors } = useTheme();
  const color = tone === "accent" ? "accent" : "ink";
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: tone === "accent" ? colors.accentSoft : colors.field }}>
      {icon ? <PhosphorIcon name={icon} size={14} color={colors[color]} /> : null}
      <Txt v="smallMedium" color={color}>{children}</Txt>
    </View>
  );
}

export const DonePill = ({ who, done }: { who: string; done: boolean }) => (
  <Pill tone={done ? "accent" : "field"} icon={done ? "check" : "clock"}>{`${who}: ${done ? "hecho" : "pendiente"}`}</Pill>
);

export function ProgressRow({ label, value, target, you }: { label: string; value: number; target: number; you?: boolean }) {
  const { colors } = useTheme();
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Txt v="small" style={{ flex: 1 }}>{label}</Txt>
        <Txt v="small" color="muted">{`${value} de ${target}`}</Txt>
      </View>
      <View style={{ height: 6, overflow: "hidden", borderRadius: 3, backgroundColor: colors.inkSoft }}>
        <View style={{ height: 6, width: `${pct}%`, minWidth: value > 0 ? undefined : 2, borderRadius: 3, backgroundColor: you ? colors.accent : colors.outlineStrong }} />
      </View>
    </View>
  );
}

/** A challenge on Retos: a proposal to answer, one that waits, a running one or a closed one. */
export function ChallengeCard({ data }: { data: ChallengeCardData }) {
  if (data.kind === "incoming") return <IncomingCard data={data} />;
  if (data.kind === "outgoing") return <OutgoingCard data={data} />;
  if (data.kind === "active") return <ActiveCard data={data} />;
  return <FinishedCard data={data} />;
}

function FinishedCard({ data }: { data: ChallengeCardData }) {
  const open = useOpen();
  return (
    <View style={{ gap: 4 }}>
      <Card pad style={{ flexDirection: "row", alignItems: "center" }} onPress={data.link === false ? undefined : () => open(`/retos/${data.id}`)}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyMedium" numberOfLines={1}>{`${data.habitName} con ${data.otherName}`}</Txt>
          <Txt v="small" color="muted" numberOfLines={1}>{data.summary}</Txt>
        </View>
        <Txt v="small" color="accent">{data.outcome}</Txt>
      </Card>
      <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </View>
  );
}

function ActiveCard({ data }: { data: ChallengeCardData }) {
  const { colors } = useTheme();
  const open = useOpen();
  const p = data.progress;
  const running = (data.items ?? []).filter((i) => i.status === "active");
  return (
    <View style={{ gap: 4 }}>
      <Card pad bar={p?.type === "weekly" ? colors.accent : undefined} onPress={() => open(`/retos/${data.id}`)}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="subtitle" numberOfLines={1}>{`${data.habitName} con ${data.otherName}`}<More label={data.moreLabel} /></Txt>
            <Txt v="small" color="muted" numberOfLines={1}>{data.summary}</Txt>
          </View>
          <PhosphorIcon name="caret-right" color={colors.muted} />
        </View>
        <StakeLine data={data} />
        {running.length > 1 ? (
          <View style={{ gap: 16 }}>
            {running.map((i) => (
              <View key={i.id} style={{ gap: 8 }}>
                <Txt v="smallMedium">{i.myHabit === i.theirHabit || !i.theirHabit ? i.myHabit : `${i.myHabit} · ${i.theirHabit}`}</Txt>
                {i.progress ? <Progress p={i.progress} otherName={data.otherName} /> : <Txt v="small" color="muted">Empieza en el próximo período.</Txt>}
              </View>
            ))}
          </View>
        ) : p ? (
          <Progress p={p} otherName={data.otherName} />
        ) : null}
      </Card>
      <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </View>
  );
}

/** Each player in the running period: bars when weekly, "hecho / pendiente" when daily. */
function Progress({ p, otherName }: { p: NonNullable<CardItem["progress"]>; otherName: string }) {
  if (p.type === "weekly")
    return (
      <>
        <ProgressRow label="Tú" value={p.you} target={p.target} you />
        <ProgressRow label={otherName} value={p.them} target={p.target} />
      </>
    );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <DonePill who="Tú" done={p.youDone} />
      <DonePill who={otherName} done={p.themDone} />
    </View>
  );
}

const More = ({ label }: { label?: string | null }) => (label ? <Txt color="muted">{` ${label}`}</Txt> : null);

function StakeLine({ data }: { data: ChallengeCardData }) {
  const money = data.fine > 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="small" color="muted" style={{ flex: 1 }}>{money ? "Multa por falla" : "Si no cumples"}</Txt>
      <Txt v={money ? "mono" : "body"} numberOfLines={1} style={{ maxWidth: "60%", textAlign: "right" }}>{stakeLabel(data.fine, data.stakeNote)}</Txt>
    </View>
  );
}

/** Who and what of a proposal: one block per sub-reto, or the single legacy proposal. */
function ProposalHead({ data, title }: { data: ChallengeCardData; title: string }) {
  const items = data.items ?? [];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar name={data.otherName} src={data.otherAvatar} preset={data.otherPreset} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="bodyMedium">{title}<More label={data.moreLabel} /></Txt>
        {items.length === 0 ? (
          <ProposalHabitLines icon={data.habitIcon ?? "target"} name={data.habitName} summary={data.summary} kind={data.habitKind ?? "Solo marcar"} requiresPhoto={data.requiresPhoto} />
        ) : (
          items.map((i) => (
            <ProposalHabitLines
              key={i.id}
              icon={i.create?.habitIcon ?? data.habitIcon ?? "target"}
              name={i.pendingFor === "me" ? i.theirHabit : i.myHabit || i.theirHabit}
              summary={[itemSummary(i.target, false), data.weeksLabel].filter(Boolean).join(" · ")}
              kind={i.create?.habitKind ?? data.habitKind ?? "Solo marcar"}
              requiresPhoto={i.requiresPhoto}
            />
          ))
        )}
      </View>
    </View>
  );
}

const LEGACY = "__legacy__";

function IncomingCard({ data }: { data: ChallengeCardData }) {
  const [sheet, setSheet] = useState(false);
  const save = useAction();
  const habits = data.habits ?? [];
  // one entry per sub-reto to answer; a card without sub-retos data answers the single legacy proposal
  const itemsToAnswer = (data.items ?? []).filter((i) => i.pendingFor === "me");
  const legacy = itemsToAnswer.length === 0;
  const pending: PendingItem[] = legacy
    ? [{ id: LEGACY, theirHabit: data.habitName, requiresPhoto: data.requiresPhoto, sourceReadable: false }]
    : itemsToAnswer.map((i) => ({ id: i.id, theirHabit: i.theirHabit, requiresPhoto: i.requiresPhoto, sourceReadable: i.create?.sourceReadable ?? true }));
  // the card may be a copy that a fresh read replaces: only what was picked is state
  const [picked, setPicked] = useState<Record<string, string>>({});
  const selection = initialItemSelection(pending, habits);
  for (const id of Object.keys(selection)) selection[id] = picked[id] ?? selection[id];

  const decline = () => void save.run(() => actions.retos.respondChallenge(data.id, false));
  function accept() {
    const ready = acceptSelectionReady(selection);
    if (!ready.ok) return save.setError(ready.error);
    void save.run(
      async () => (legacy ? actions.retos.respondChallenge(data.id, true, selection[LEGACY]) : actions.retos.acceptChallengeWithHabits(data.id, toAcceptChoices(selection))),
      { success: () => setSheet(false) },
    );
  }
  /** Same-name habit already chosen: one tap. Creating a habit still opens the sheet. */
  function onAccept() {
    save.setError(null);
    if (canAcceptDirectly(selection)) accept();
    else setSheet(true);
  }

  return (
    <Card pad>
      <ProposalHead data={data} title={`${data.otherName} te propone un reto`} />
      <StakeLine data={data} />
      {sheet ? null : <FieldNote error={save.error} />}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Rechazar" variant="secondary" disabled={save.pending} style={{ flex: 1 }} onPress={decline} />
        <Button label="Aceptar" disabled={save.pending} style={{ flex: 1 }} onPress={onAccept} />
      </View>
      <Sheet
        open={sheet}
        title={pending.length > 1 ? "Elige tus hábitos" : "Elige tu hábito"}
        onClose={() => setSheet(false)}
        footer={
          <>
            <FieldNote error={save.error} />
            <Button label="Aceptar reto" pending={save.pending} disabled={Object.values(selection).some((v) => !v)} onPress={accept} />
            <Button label="Cancelar" variant="ghost" onPress={() => setSheet(false)} />
          </>
        }
      >
        {pending.map((p, index) => {
          const choices = eligibleFor(habits, p.requiresPhoto);
          const source = itemsToAnswer.find((i) => i.id === p.id);
          return (
            <View key={p.id} style={{ gap: 8 }}>
              {pending.length > 1 ? <Txt v="smallMedium">{`Sub-reto ${index + 1} de ${pending.length}`}</Txt> : null}
              <AcceptOptions
                otherName={data.otherName}
                proposedName={p.theirHabit}
                createSubline={source?.create?.createSubline ?? data.createSubline ?? ""}
                createSimple={source?.create?.createSimple ?? data.createSimple ?? false}
                habits={choices}
                canCreate={p.sourceReadable && defaultAcceptSelection(p.theirHabit, choices).canCreate}
                sourceReadable={legacy ? (data.sourceReadable ?? true) : p.sourceReadable}
                selected={selection[p.id] ?? ""}
                onSelect={(v) => setPicked((cur) => ({ ...cur, [p.id]: v }))}
              />
            </View>
          );
        })}
      </Sheet>
    </Card>
  );
}

function OutgoingCard({ data }: { data: ChallengeCardData }) {
  const save = useAction();
  const open = useOpen();
  return (
    <Card pad>
      <ProposalHead data={data} title={`Esperando a ${data.otherName}`} />
      <StakeLine data={data} />
      <FieldNote error={save.error} />
      <Button label="Editar reto" variant="secondary" onPress={() => open(`/retos/${data.id}/editar`)} />
      <Button label="Cancelar propuesta" variant="secondary" pending={save.pending} onPress={() => void save.run(() => actions.retos.requestCancel(data.id))} />
      <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </Card>
  );
}

/** A quiet button that asks before it runs; the answer of a refused write shows under it. */
export function AskButton({ label, pendingLabel, variant = "ghost", title, body, confirm, cancel, danger, save, onConfirm }: {
  label: string; pendingLabel?: string; variant?: "ghost" | "secondary"; title: string; body?: ReactNode; confirm: string; cancel?: string; danger?: boolean; save: ReturnType<typeof useAction>; onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Button label={save.pending && pendingLabel ? pendingLabel : label} variant={variant} pending={save.pending} onPress={() => setAsking(true)} />
      <FieldNote error={save.error} />
      <ConfirmSheet open={asking} title={title} body={body} confirm={confirm} cancel={cancel} danger={danger} onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); onConfirm(); }} />
    </View>
  );
}

/** Deletes the challenge for both people, including debts. Confirms first. `leave`: the detail screen goes back to Retos. */
export function DeleteChallengeButton({ id, otherName, leave = false }: { id: string; otherName: string; leave?: boolean }) {
  const save = useAction();
  const goTo = useGoTo();
  return (
    <AskButton
      label="Eliminar"
      title={`¿Eliminar el reto con ${otherName}?`}
      body="Se borra para los dos, multa y deudas incluidas. No se puede deshacer."
      confirm="Eliminar"
      save={save}
      onConfirm={() => void save.run(() => actions.retos.deleteChallenge(id), { success: () => leave && goTo("/retos") })}
    />
  );
}

/** Mutual cancel of an active challenge: the second request ends it. */
export function CancelChallengeButton({ id, otherName, requestedByMe, requestedByOther }: { id: string; otherName: string; requestedByMe: boolean; requestedByOther: boolean }) {
  const save = useAction();
  const [asked, setAsked] = useState(false);
  if (asked || requestedByMe) return <Txt v="small" color="muted">{`Pediste cancelar el reto. Falta que ${otherName} lo confirme.`}</Txt>;
  return (
    <View style={{ gap: 8 }}>
      {requestedByOther ? <Txt v="small" color="muted">{`${otherName} pidió cancelar el reto.`}</Txt> : null}
      <AskButton
        label={requestedByOther ? "Confirmar cancelación" : "Pedir cancelar el reto"}
        title={requestedByOther ? `¿Cancelar el reto con ${otherName}?` : `¿Pedir a ${otherName} cancelar el reto?`}
        body={requestedByOther ? undefined : "Se cancela cuando los dos lo confirmen."}
        confirm={requestedByOther ? "Confirmar cancelación" : "Pedir cancelar"}
        cancel="Volver"
        save={save}
        onConfirm={() => void save.run(() => actions.retos.requestCancel(id), { success: (r) => { if (!r.cancelled) setAsked(true); } })}
      />
    </View>
  );
}
