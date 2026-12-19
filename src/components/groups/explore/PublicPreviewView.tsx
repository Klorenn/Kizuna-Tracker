"use client";

import { useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { eligibleGroupHabits, eligibleOptsForReto, type GroupHabitCandidate } from "@/domain/group-habits";
import type { GroupHabitChoice, GroupPublicPreview, GroupRetoEntry, GroupRetoHabitChoice, GroupResult } from "@/lib/groups-contract";
import { assertOnline } from "@/lib/offline-copy";
import { HabitChoice } from "../create/HabitChoice";
import { CONSENT_LINE } from "../join/InvitePreviewView";
import { JOIN_ERRORS } from "../join/logic";
import { memberCountLabel, retoLine } from "../list/format";
import { ErrorLine, GroupIconTile, NumText } from "../list/parts";

function defaultLinks(retos: GroupRetoEntry[]): GroupRetoHabitChoice[] {
  return retos.map((r) => ({ retoId: r.id, habit: { kind: "create" } }));
}

export function PublicPreviewView({
  preview,
  habits,
  candidates,
  linkedIds = [],
  alreadyMember = false,
  groupHref,
  join,
  onJoined,
}: {
  preview: GroupPublicPreview;
  habits: { id: string; name: string }[];
  candidates?: GroupHabitCandidate[];
  linkedIds?: string[];
  alreadyMember?: boolean;
  groupHref?: string;
  join: (groupId: string, links: GroupRetoHabitChoice[]) => Promise<GroupResult<{ id: string }>>;
  onJoined: (id: string) => void;
}) {
  const retos = preview.retos;
  const [links, setLinks] = useState<GroupRetoHabitChoice[]>(() => defaultLinks(retos));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const inflight = useRef(false);
  const busy = pending || done;
  const href = groupHref ?? `/grupos/${preview.id}`;

  function submit() {
    if (inflight.current) return;
    setError(null);
    if (!assertOnline(setError)) return;
    if (links.length !== retos.length || links.some((l) => l.habit.kind === "habit" && !l.habit.habitId)) {
      setError(JOIN_ERRORS.habit);
      return;
    }
    inflight.current = true;
    start(async () => {
      try {
        const r = await join(preview.id, links);
        if (r.ok) {
          setDone(true);
          onJoined(r.data.id);
        } else {
          inflight.current = false;
          setError(r.error);
        }
      } catch {
        inflight.current = false;
        setError(JOIN_ERRORS.generic);
      }
    });
  }

  const canJoin = !alreadyMember && !preview.full;
  const picked = new Set(links.flatMap((l) => (l.habit.kind === "habit" && l.habit.habitId ? [l.habit.habitId] : [])));

  return (
    <Card className="flex flex-col items-center gap-4 px-6 py-8 text-center">
      <GroupIconTile icon={preview.icon} color={preview.color} large />
      <div className="flex min-w-0 max-w-full flex-col gap-1">
        <h1 className="text-title font-semibold text-ink wrap-anywhere">{preview.name}</h1>
        {preview.description ? <p className="text-body text-muted wrap-anywhere">{preview.description}</p> : null}
        {retos.map((reto) => (
          <p key={reto.id} className="text-body text-muted wrap-anywhere">
            <NumText>{retoLine(reto)}</NumText>
          </p>
        ))}
        <p className="text-small text-muted">
          <NumText>{memberCountLabel(preview.memberCount)}</NumText>
        </p>
      </div>

      {alreadyMember ? (
        <>
          <p className="text-body text-ink">Ya eres parte de este grupo.</p>
          <ButtonLink href={href}>Ver el grupo</ButtonLink>
        </>
      ) : preview.full ? (
        <p className="text-body text-ink">Este grupo está completo.</p>
      ) : null}

      {canJoin ? (
        <form
          className="flex w-full flex-col gap-4 text-left"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) submit();
          }}
        >
          {retos.map((reto, i) => {
            const habit = links[i]?.habit ?? { kind: "create" as const };
            const others = new Set([...linkedIds, ...[...picked].filter((id) => !(habit.kind === "habit" && habit.habitId === id))]);
            const offered = candidates ? eligibleGroupHabits(candidates, others, eligibleOptsForReto(reto)) : habits;
            return (
              <div key={reto.id} className="flex flex-col gap-2">
                <p className="text-small text-ink">{retos.length > 1 ? `Tu hábito para «${reto.name}»` : "Tu hábito para este grupo"}</p>
                <HabitChoice
                  commitmentName={reto.name}
                  habits={offered}
                  value={habit}
                  onChange={(next: GroupHabitChoice) => setLinks(links.map((l, j) => (j === i ? { ...l, habit: next } : l)))}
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
      ) : null}
    </Card>
  );
}
