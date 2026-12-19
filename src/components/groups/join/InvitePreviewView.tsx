"use client";

import { useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FUND_DISCLAIMER } from "@/domain/group-fines";
import { eligibleGroupHabits, eligibleOptsForReto, type GroupHabitCandidate } from "@/domain/group-habits";
import { formatCLP } from "@/domain/ledger";
import type { GroupActions, GroupHabitChoice, GroupInvitePreview, GroupRetoEntry, GroupRetoHabitChoice } from "@/lib/groups-contract";
import { HabitChoice } from "../create/HabitChoice";
import { commitmentLine, memberCountLabel, retoLine } from "../list/format";
import { ErrorLine, GroupIconTile, NumText } from "../list/parts";
import { assertOnline } from "@/lib/offline-copy";
import { JOIN_ERRORS, runJoin } from "./logic";

export const CONSENT_LINE = "Los miembros verán tus registros de estos hábitos, y las fotos de los que pidan foto.";

function retosOfPreview(preview: GroupInvitePreview): GroupRetoEntry[] {
  if (preview.retos?.length) return preview.retos;
  return [
    {
      id: "00000000-0000-4000-8000-000000000001",
      kind: "marca",
      name: preview.commitment.name,
      icon: preview.commitment.icon,
      targetPerWeek: preview.commitment.targetPerWeek,
      requiresPhoto: preview.commitment.requiresPhoto,
      sortOrder: 0,
      next: null,
    },
  ];
}

function defaultLinks(retos: GroupRetoEntry[]): GroupRetoHabitChoice[] {
  return retos.map((r) => ({ retoId: r.id, habit: { kind: "create" } }));
}

/**
 * Body of the join step: one habit choice per live reto, the consent line, "Unirme" and a reserved error slot.
 */
export function InviteJoinForm({
  commitmentName,
  retos,
  habits,
  candidates,
  linkedIds = [],
  choice,
  links,
  onChoice,
  onLinks,
  busy,
  error,
  onSubmit,
}: {
  commitmentName?: string;
  retos?: GroupRetoEntry[];
  habits: { id: string; name: string }[];
  candidates?: GroupHabitCandidate[];
  linkedIds?: string[];
  choice?: GroupHabitChoice;
  links?: GroupRetoHabitChoice[];
  onChoice?: (c: GroupHabitChoice) => void;
  onLinks?: (c: GroupRetoHabitChoice[]) => void;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
}) {
  const live = retos && retos.length > 0 ? retos : null;
  const chosen = links ?? (live ? defaultLinks(live) : [{ retoId: "one", habit: choice ?? { kind: "create" } }]);
  const picked = new Set(chosen.flatMap((l) => (l.habit.kind === "habit" && l.habit.habitId ? [l.habit.habitId] : [])));
  return (
    <form
      className="flex w-full flex-col gap-4 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit();
      }}
    >
      {(live ?? [{ id: "one", name: commitmentName ?? "el reto" } as GroupRetoEntry]).map((reto, i) => {
        const habit = chosen[i]?.habit ?? { kind: "create" as const };
        const others = new Set([...linkedIds, ...[...picked].filter((id) => !(habit.kind === "habit" && habit.habitId === id))]);
        const offered = candidates && live ? eligibleGroupHabits(candidates, others, eligibleOptsForReto(reto)) : habits;
        return (
          <div key={reto.id} className="flex flex-col gap-2">
            <p className="text-small text-ink">{live && live.length > 1 ? `Tu hábito para «${reto.name}»` : "Tu hábito para este grupo"}</p>
            <HabitChoice
              commitmentName={reto.name || commitmentName || ""}
              habits={offered}
              value={habit}
              onChange={(next) => {
                if (onLinks && live) {
                  onLinks(chosen.map((l, j) => (j === i ? { ...l, habit: next } : l)));
                } else {
                  onChoice?.(next);
                }
              }}
              errorId={error === JOIN_ERRORS.habit ? "join-habit-error" : undefined}
            />
          </div>
        );
      })}
      <p className="text-small text-muted">{CONSENT_LINE}</p>
      <div data-form-error className="min-h-10">
        {error ? <ErrorLine id={error === JOIN_ERRORS.habit ? "join-habit-error" : undefined} message={error} /> : null}
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Uniéndote…" : "Unirme"}
      </Button>
    </form>
  );
}

/**
 * Props:
 *  - preview: GroupInvitePreview | null  (null = invalid link)
 *  - signedIn: boolean, loginHref: string  (signed out: a link to log in, the consent line first)
 *  - habits: { id, name }[]  the person's eligible habits
 *  - alreadyMember?: boolean, groupHref?: string  (link to the group; default /grupos)
 *  - code: string, actions: Pick<GroupActions, "join">, onJoined: (id: string) => void
 * Shows only what the preview carries: never member names.
 */
export function InvitePreviewView({
  preview,
  signedIn,
  loginHref,
  habits,
  candidates,
  linkedIds = [],
  alreadyMember = false,
  groupHref = "/grupos",
  code,
  actions,
  onJoined,
  fine = null,
}: {
  /** Optional addition: the fine in force, shown with "La multa solo aplica si la aceptas." (it binds nobody by joining). */
  fine?: { amount: number; purpose: string } | null;
  preview: GroupInvitePreview | null;
  signedIn: boolean;
  loginHref: string;
  habits: { id: string; name: string }[];
  candidates?: GroupHabitCandidate[];
  linkedIds?: string[];
  alreadyMember?: boolean;
  groupHref?: string;
  code: string;
  actions: Pick<GroupActions, "join">;
  onJoined: (id: string) => void;
}) {
  const retos = preview ? retosOfPreview(preview) : [];
  const [links, setLinks] = useState<GroupRetoHabitChoice[]>(() => defaultLinks(retos));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const inflight = useRef(false);
  const busy = pending || done;

  function join() {
    if (inflight.current) return;
    setError(null);
    if (!assertOnline(setError)) return;
    if (links.length !== retos.length || links.some((l) => l.habit.kind === "habit" && !l.habit.habitId)) {
      setError(JOIN_ERRORS.habit);
      return;
    }
    start(async () => {
      const r = await runJoin({
        guard: inflight,
        code,
        links,
        join: actions.join,
        onJoined: (id) => {
          setDone(true);
          onJoined(id);
        },
      });
      if (r && !r.ok) setError(r.error);
    });
  }

  if (!preview) {
    return (
      <Card className="flex flex-col items-center gap-4 px-6 py-8 text-center">
        <p className="text-body font-semibold text-ink">Este enlace ya no sirve. Pide uno nuevo.</p>
        <ButtonLink href={groupHref} variant="secondary" className="w-auto!">
          Ir a Grupos
        </ButtonLink>
      </Card>
    );
  }

  const canJoin = !alreadyMember && !preview.full;
  return (
    <Card className="flex flex-col items-center gap-4 px-6 py-8 text-center">
      <GroupIconTile icon={preview.icon} color={preview.color} large />
      <div className="flex min-w-0 max-w-full flex-col gap-1">
        <h1 className="text-title font-semibold text-ink wrap-anywhere">Te invitaron a {preview.name}</h1>
        {retos.map((reto) => (
          <p key={reto.id} className="text-body text-muted wrap-anywhere">
            <NumText>{retoLine(reto)}</NumText>
          </p>
        ))}
        {retos.length === 0 ? (
          <p className="text-body text-muted wrap-anywhere">
            <NumText>{commitmentLine(preview.commitment)}</NumText>
          </p>
        ) : null}
        <p className="text-small text-muted">
          <NumText>{memberCountLabel(preview.memberCount)}</NumText>
        </p>
      </div>

      {fine && !alreadyMember && !preview.full ? (
        <div className="flex w-full min-w-0 flex-col gap-1 rounded-md bg-field px-4 py-3 text-left">
          <p className="text-body font-semibold text-ink wrap-anywhere">
            <NumText>{`Multa: ${formatCLP(fine.amount)} por semana incumplida`}</NumText>
          </p>
          <p className="text-small text-muted wrap-anywhere">{`Para: ${fine.purpose}`}</p>
          <p className="text-small text-ink">La multa solo aplica si la aceptas.</p>
          <p className="text-small text-pretty text-muted">{FUND_DISCLAIMER}</p>
        </div>
      ) : null}

      {alreadyMember ? (
        <>
          <p className="text-body text-ink">Ya eres parte de este grupo.</p>
          <ButtonLink href={groupHref}>Ver el grupo</ButtonLink>
        </>
      ) : preview.full ? (
        <p className="text-body text-ink">Este grupo está completo.</p>
      ) : null}

      {canJoin && signedIn ? (
        <InviteJoinForm
          commitmentName={preview.commitment.name}
          retos={retos}
          habits={habits}
          candidates={candidates}
          linkedIds={linkedIds}
          links={links}
          onLinks={setLinks}
          busy={busy}
          error={error}
          onSubmit={join}
        />
      ) : null}

      {canJoin && !signedIn ? (
        <>
          <p className="text-small text-muted">{CONSENT_LINE}</p>
          <ButtonLink href={loginHref}>Inicia sesión para unirte</ButtonLink>
        </>
      ) : null}
    </Card>
  );
}
