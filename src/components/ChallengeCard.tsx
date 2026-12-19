"use client";

import { CaretRight, Check, Clock, Warning } from "@phosphor-icons/react";
import { OfflineLink } from "@/components/OfflineLink";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { acceptChallengeWithHabits, deleteChallenge, requestCancel, respondChallenge } from "@/app/(app)/retos/actions";
import { AcceptOptions, ProposalHabitLines } from "@/components/AcceptOptions";
import type { IconKey } from "@/domain/presets";
import { defaultAcceptSelection } from "@/lib/challenge-accept";
import {
  acceptSelectionReady,
  canAcceptDirectly,
  eligibleFor,
  initialItemSelection,
  itemSummary,
  toAcceptChoices,
  type PendingItem,
} from "@/lib/item-accept";
import { stakeLabel } from "@/lib/challenge-form";
import { assertOnline } from "@/lib/offline-copy";
import type { CardItem } from "@/lib/retos-cards";
import { Avatar } from "./ui/Avatar";
import { Button, ButtonLink } from "./ui/Button";
import { Card } from "./ui/Card";
import { Sheet } from "./ui/Sheet";

/** Static status label: icon + text, never color alone. */
export function Pill({
  tone = "field",
  icon,
  children,
}: {
  tone?: "field" | "accent";
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-[10px] py-1 text-small font-medium ${
        tone === "accent" ? "bg-accent-soft text-accent" : "bg-field text-ink"
      }`}
    >
      {icon}
      {children}
    </span>
  );
}

export const DonePill = ({ who, done }: { who: string; done: boolean }) => (
  <Pill tone={done ? "accent" : "field"} icon={done ? <Check size={14} weight="light" aria-hidden /> : <Clock size={14} weight="light" aria-hidden />}>
    {who}: {done ? "hecho" : "pendiente"}
  </Pill>
);

function ErrorLine({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-[6px] text-small text-ink">
      <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
      {message}
    </p>
  );
}

export function ProgressRow({ label, value, target, you }: { label: string; value: number; target: number; you?: boolean }) {
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div className="flex flex-col gap-[6px]">
      <div className="flex items-center gap-2 text-small">
        <p className="flex-1 text-ink">{label}</p>
        <p className="text-muted">
          {value} de {target}
        </p>
      </div>
      <div className="h-[6px] overflow-hidden rounded-full bg-ink-soft">
        <div
          className={`h-[6px] rounded-[3px] ${you ? "bg-accent" : "bg-outline-strong"}`}
          style={{ width: `${pct}%`, minWidth: value > 0 ? undefined : 2 }}
        />
      </div>
    </div>
  );
}

export type HabitChoice = { id: string; name: string; requiresPhoto: boolean };

export type ChallengeCardData = {
  id: string;
  kind: "incoming" | "outgoing" | "active" | "finished";
  otherName: string;
  /** Rival's uploaded photo URL and bundled preset (the avatar shown on proposal cards). */
  otherAvatar?: string | null;
  otherPreset?: number | null;
  habitName: string;
  summary: string;
  fine: number;
  /** Written consequence when the stake is not money. */
  stakeNote?: string | null;
  requiresPhoto: boolean;
  /** Active: progress per player in the current period (weekly) or today's state (daily). */
  progress?:
    | { type: "weekly"; target: number; you: number; them: number }
    | { type: "daily"; youDone: boolean; themDone: boolean };
  /** Finished: outcome label ("Ganaste", "Perdiste", "Empate", "Cancelado", "Rechazado"). */
  outcome?: string;
  /** Declined challenges have no detail screen: the card itself is the delete surface. */
  link?: boolean;
  habits?: HabitChoice[];
  /** Proposals: the proposer habit as it is shown (icon, kind of record) and the "Crear" option. */
  habitIcon?: IconKey;
  habitKind?: string;
  createSubline?: string;
  /** The new habit cannot keep the proposer log type: it is created as "Solo marcar". */
  createSimple?: boolean;
  /** false when the proposer habit could not be read: "Crear" is not offered. */
  sourceReadable?: boolean;
  /** "4 semanas": shown on each sub-reto line of a proposal. */
  weeksLabel?: string;
  /** Live sub-retos (proposed or active) in position order; the first one is the card title. */
  items?: CardItem[];
  /** "+2 sub-retos" when the challenge has more than one live item. */
  moreLabel?: string | null;
};

export function ChallengeCard({ data }: { data: ChallengeCardData }) {
  if (data.kind === "incoming") return <IncomingCard data={data} />;
  if (data.kind === "outgoing") return <OutgoingCard data={data} />;
  if (data.kind === "active") return <ActiveCard data={data} />;
  const body = (
    <div className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <p className="truncate text-body font-medium text-ink">
          {data.habitName} con {data.otherName}
        </p>
        <p className="truncate text-small text-muted">{data.summary}</p>
      </div>
      <p className="shrink-0 text-small text-accent">{data.outcome}</p>
    </div>
  );
  return (
    <Card className="flex flex-col gap-3 p-4">
      {data.link === false ? body : (
        <OfflineLink href={`/retos/${data.id}`} className="block">
          {body}
        </OfflineLink>
      )}
      <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </Card>
  );
}

function ActiveCard({ data }: { data: ChallengeCardData }) {
  const p = data.progress;
  const activeItems = (data.items ?? []).filter((i) => i.status === "active");
  const multiActive = activeItems.length > 1;
  return (
    <div className="flex flex-col gap-2">
    <OfflineLink href={`/retos/${data.id}`} className="block">
      <Card accent={p?.type === "weekly"} className="flex flex-col gap-3 p-4 pl-[19px]">
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <p className="truncate text-[17px] font-semibold leading-[1.3] tracking-[-0.02em] text-ink">
              {data.habitName} con {data.otherName}
              {data.moreLabel ? <span className="font-normal text-muted"> {data.moreLabel}</span> : null}
            </p>
            <p className="truncate text-small text-muted">{data.summary}</p>
          </div>
          <CaretRight size={20} weight="light" className="shrink-0 text-muted" aria-hidden />
        </div>
        <StakeLine data={data} />
        {multiActive ? (
          <div className="flex flex-col gap-4">
            {activeItems.map((i) => (
              <ItemProgressBlock key={i.id} item={i} otherName={data.otherName} />
            ))}
          </div>
        ) : p?.type === "weekly" ? (
          <>
            <ProgressRow label="Tú" value={p.you} target={p.target} you />
            <ProgressRow label={data.otherName} value={p.them} target={p.target} />
          </>
        ) : p?.type === "daily" ? (
          <div className="flex flex-wrap gap-2">
            <DonePill who="Tú" done={p.youDone} />
            <DonePill who={data.otherName} done={p.themDone} />
          </div>
        ) : null}
      </Card>
    </OfflineLink>
    <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </div>
  );
}

/** One active sub-reto of a card: its habits and each player's progress in the running period. */
function ItemProgressBlock({ item, otherName }: { item: CardItem; otherName: string }) {
  const p = item.progress;
  const name = item.myHabit === item.theirHabit || !item.theirHabit ? item.myHabit : `${item.myHabit} · ${item.theirHabit}`;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-small font-medium text-ink">{name}</p>
      {p?.type === "weekly" ? (
        <>
          <ProgressRow label="Tú" value={p.you} target={p.target} you />
          <ProgressRow label={otherName} value={p.them} target={p.target} />
        </>
      ) : p?.type === "daily" ? (
        <div className="flex flex-wrap gap-2">
          <DonePill who="Tú" done={p.youDone} />
          <DonePill who={otherName} done={p.themDone} />
        </div>
      ) : (
        <p className="text-small text-muted">Empieza en el próximo período.</p>
      )}
    </div>
  );
}

const LEGACY = "__legacy__";

function IncomingCard({ data }: { data: ChallengeCardData }) {
  const [sheet, setSheet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const habits = data.habits ?? [];
  const readable = data.sourceReadable ?? true;
  // one entry per sub-reto to answer; a card without sub-retos data answers the single legacy proposal
  const itemsToAnswer = (data.items ?? []).filter((i) => i.pendingFor === "me");
  const legacy = itemsToAnswer.length === 0;
  const pending: PendingItem[] = legacy
    ? [{ id: LEGACY, theirHabit: data.habitName, requiresPhoto: data.requiresPhoto, sourceReadable: false }]
    : itemsToAnswer.map((i) => ({
        id: i.id,
        theirHabit: i.theirHabit,
        requiresPhoto: i.requiresPhoto,
        sourceReadable: i.create?.sourceReadable ?? true,
      }));
  const [selection, setSelection] = useState(() => initialItemSelection(pending, habits));

  // the actions revalidate /retos: no router refresh needed
  function decline() {
    setError(null);
    if (!assertOnline(setError)) return;
    start(async () => {
      const r = await respondChallenge(data.id, false);
      if (!r.ok) setError(r.error);
    });
  }
  function accept() {
    const ready = acceptSelectionReady(selection);
    if (!ready.ok) return setError(ready.error);
    if (!assertOnline(setError)) return;
    start(async () => {
      setError(null);
      const r = legacy
        ? await respondChallenge(data.id, true, selection[LEGACY])
        : await acceptChallengeWithHabits(data.id, toAcceptChoices(selection));
      if (r.ok) setSheet(false);
      else setError(r.error);
    });
  }

  /** Same-name habit already chosen: one tap. Creating a habit still opens the sheet. */
  function onAcceptClick() {
    setError(null);
    if (canAcceptDirectly(selection)) accept();
    else setSheet(true);
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={data.otherName} src={data.otherAvatar} preset={data.otherPreset} />
        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <p className="text-body font-medium text-ink">
            {data.otherName} te propone un reto
            {data.moreLabel ? <span className="font-normal text-muted"> {data.moreLabel}</span> : null}
          </p>
          <ProposalSummary data={data} />
        </div>
      </div>
      <StakeLine data={data} />
      {error && !sheet ? <ErrorLine message={error} /> : null}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={busy} onClick={decline}>
          Rechazar
        </Button>
        <Button disabled={busy} onClick={onAcceptClick}>
          Aceptar
        </Button>
      </div>
      <Sheet open={sheet} title={pending.length > 1 ? "Elige tus hábitos" : "Elige tu hábito"} onClose={() => setSheet(false)}>
        {pending.map((p, index) => {
          const choices = eligibleFor(habits, p.requiresPhoto);
          const source = itemsToAnswer.find((i) => i.id === p.id);
          const canCreate = p.sourceReadable && defaultAcceptSelection(p.theirHabit, choices).canCreate;
          return (
            <div key={p.id} className="flex flex-col gap-2">
              {pending.length > 1 ? (
                <p className="text-small font-medium text-ink">
                  Sub-reto {index + 1} de {pending.length}
                </p>
              ) : null}
              <AcceptOptions
                otherName={data.otherName}
                proposedName={p.theirHabit}
                createSubline={source?.create?.createSubline ?? data.createSubline ?? ""}
                createSimple={source?.create?.createSimple ?? data.createSimple ?? false}
                habits={choices}
                canCreate={canCreate}
                sourceReadable={legacy ? readable : p.sourceReadable}
                selected={selection[p.id] ?? ""}
                onSelect={(v) => setSelection((cur) => ({ ...cur, [p.id]: v }))}
              />
            </div>
          );
        })}
        {error ? <ErrorLine message={error} /> : null}
        <Button disabled={busy || Object.values(selection).some((v) => !v)} onClick={accept}>
          Aceptar reto
        </Button>
        <Button variant="ghost" onClick={() => setSheet(false)}>
          Cancelar
        </Button>
      </Sheet>
    </Card>
  );
}

/**
 * Proposal lines: icon + habit · frequency · weeks, then the kind of record (and "Con foto"). One block per sub-reto
 * when the card carries them; the legacy single proposal otherwise.
 */
function StakeLine({ data }: { data: ChallengeCardData }) {
  const money = data.fine > 0;
  return (
    <div className="flex items-center gap-2 text-small">
      <p className="flex-1 text-muted">{money ? "Multa por falla" : "Si no cumples"}</p>
      <p
        className={`max-w-[60%] truncate text-right ${money ? "font-mono text-[15px] font-medium text-ink" : "text-body text-ink"}`}
      >
        {stakeLabel(data.fine, data.stakeNote)}
      </p>
    </div>
  );
}

function ProposalSummary({ data }: { data: ChallengeCardData }) {
  const items = data.items ?? [];
  if (items.length === 0) {
    return (
      <ProposalHabitLines
        icon={data.habitIcon ?? "target"}
        name={data.habitName}
        summary={data.summary}
        kind={data.habitKind ?? "Solo marcar"}
        requiresPhoto={data.requiresPhoto}
      />
    );
  }
  return (
    <>
      {items.map((i) => (
        <ProposalHabitLines
          key={i.id}
          icon={i.create?.habitIcon ?? data.habitIcon ?? "target"}
          name={i.pendingFor === "me" ? i.theirHabit : i.myHabit || i.theirHabit}
          summary={[itemSummary(i.target, false), data.weeksLabel].filter(Boolean).join(" · ")}
          kind={i.create?.habitKind ?? data.habitKind ?? "Solo marcar"}
          requiresPhoto={i.requiresPhoto}
        />
      ))}
    </>
  );
}

function OutgoingCard({ data }: { data: ChallengeCardData }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={data.otherName} src={data.otherAvatar} preset={data.otherPreset} />
        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <p className="text-body font-medium text-ink">
            Esperando a {data.otherName}
            {data.moreLabel ? <span className="font-normal text-muted"> {data.moreLabel}</span> : null}
          </p>
          <ProposalSummary data={data} />
        </div>
      </div>
      <StakeLine data={data} />
      {error ? <ErrorLine message={error} /> : null}
      <ButtonLink href={`/retos/${data.id}/editar`} variant="secondary">
        Editar reto
      </ButtonLink>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => {
          setError(null);
          if (!assertOnline(setError)) return;
          start(async () => {
            const r = await requestCancel(data.id);
            if (r.ok) router.refresh();
            else setError(r.error);
          });
        }}
      >
        Cancelar propuesta
      </Button>
      <DeleteChallengeButton id={data.id} otherName={data.otherName} />
    </Card>
  );
}

/** Deletes the challenge for both people, including debts. Confirms first. */
export function DeleteChallengeButton({
  id,
  otherName,
  leave = false,
}: {
  id: string;
  otherName: string;
  /** Detail screen: leave it after the row is gone. */
  leave?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="ghost"
        disabled={busy}
        onClick={() => {
          if (!window.confirm(`¿Eliminar el reto con ${otherName}? Se borra para los dos, multa y deudas incluidas. No se puede deshacer.`)) return;
          setError(null);
          if (!assertOnline(setError)) return;
          start(async () => {
            const r = await deleteChallenge(id);
            if (!r.ok) return setError(r.error);
            if (leave) router.replace("/retos");
            else router.refresh();
          });
        }}
      >
        Eliminar
      </Button>
      {error ? <ErrorLine message={error} /> : null}
    </div>
  );
}

/** Mutual cancel of an active challenge: the second request ends it. */
export function CancelChallengeButton({
  id,
  otherName,
  requestedByMe,
  requestedByOther,
}: {
  id: string;
  otherName: string;
  requestedByMe: boolean;
  requestedByOther: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(requestedByMe);
  const [busy, start] = useTransition();
  const router = useRouter();

  if (asked) {
    return (
      <p className="text-small text-muted">Pediste cancelar el reto. Falta que {otherName} lo confirme.</p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {requestedByOther ? (
        <p className="text-small text-muted">{otherName} pidió cancelar el reto.</p>
      ) : null}
      <Button
        variant="ghost"
        disabled={busy}
        onClick={() => {
          const msg = requestedByOther
            ? `¿Cancelar el reto con ${otherName}?`
            : `¿Pedir a ${otherName} cancelar el reto? Se cancela cuando los dos lo confirmen.`;
          if (!window.confirm(msg)) return;
          setError(null);
          if (!assertOnline(setError)) return;
          start(async () => {
            const r = await requestCancel(id);
            if (!r.ok) return setError(r.error);
            if (!r.cancelled) setAsked(true);
            router.refresh();
          });
        }}
      >
        {requestedByOther ? "Confirmar cancelación" : "Pedir cancelar el reto"}
      </Button>
      {error ? <ErrorLine message={error} /> : null}
    </div>
  );
}
