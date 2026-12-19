"use client";

/**
 * Prompt for a member who still has live retos to link: create or pick a habit, same consent as joining.
 */
import { useRef, useState } from "react";
import { LoadFailed } from "@/components/LoadFailed";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { eligibleGroupHabits, eligibleOptsForReto, type GroupHabitCandidate } from "@/domain/group-habits";
import type { GroupActions, GroupHabitChoice, GroupRetoEntry, GroupRetoHabitChoice } from "@/lib/groups-contract";
import { assertOnline } from "@/lib/offline-copy";
import { CONSENT_LINE } from "../join/InvitePreviewView";
import { HabitChoice } from "../create/HabitChoice";
import { linkPendingRetos } from "./group-logic";
import { ErrorLine } from "./parts";

export function LinkRetoPrompt({
  groupId,
  retos,
  pendingLinks,
  candidates,
  linkedIds,
  retryHref,
  linkReto,
  onLinked,
}: {
  groupId: string;
  retos: GroupRetoEntry[];
  pendingLinks: string[];
  /** null = the habits read failed. */
  candidates: GroupHabitCandidate[] | null;
  linkedIds: string[];
  retryHref: string;
  linkReto: GroupActions["linkReto"];
  onLinked: () => void;
}) {
  const pending = retos.filter((r) => pendingLinks.includes(r.id));
  const [links, setLinks] = useState<GroupRetoHabitChoice[]>(() => pending.map((r) => ({ retoId: r.id, habit: { kind: "create" } })));
  const [linked, setLinked] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inflight = useRef(false);

  if (pending.length === 0) return null;
  if (candidates === null) return <LoadFailed href={retryHref} />;

  const picked = new Set(links.flatMap((l) => (l.habit.kind === "habit" && l.habit.habitId ? [l.habit.habitId] : [])));

  async function submit() {
    if (inflight.current) return;
    setError(null);
    if (!assertOnline(setError)) return;
    if (links.some((l) => l.habit.kind === "habit" && !l.habit.habitId)) {
      setError("Elige uno de tus hábitos.");
      return;
    }
    inflight.current = true;
    setBusy(true);
    try {
      const remaining = links.filter((l) => pendingLinks.includes(l.retoId));
      const r = await linkPendingRetos(groupId, remaining, linked, linkReto);
      setLinked(new Set(r.linked));
      if (!r.ok) {
        setError(r.error);
        if (r.linked.length > 0) onLinked();
        return;
      }
      onLinked();
    } catch {
      setError("No pudimos completar la acción. Inténtalo de nuevo.");
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <p className="text-body text-ink">Elige un hábito para cada reto nuevo.</p>
      {pending.map((reto, i) => {
        const habit = links[i]?.habit ?? { kind: "create" as const };
        const others = new Set([...linkedIds, ...[...picked].filter((id) => !(habit.kind === "habit" && habit.habitId === id))]);
        const offered = eligibleGroupHabits(candidates, others, eligibleOptsForReto(reto));
        return (
          <div key={reto.id} className="flex flex-col gap-2">
            <p className="text-small text-ink">{pending.length > 1 ? `Tu hábito para «${reto.name}»` : "Tu hábito para este grupo"}</p>
            <HabitChoice
              commitmentName={reto.name}
              habits={offered}
              value={habit}
              onChange={(next: GroupHabitChoice) => setLinks((cur) => cur.map((l, j) => (j === i ? { ...l, habit: next } : l)))}
            />
          </div>
        );
      })}
      <p className="text-small text-muted">{CONSENT_LINE}</p>
      <div data-form-error className="min-h-10">
        {error ? <ErrorLine>{error}</ErrorLine> : null}
      </div>
      <Button disabled={busy} onClick={() => void submit()}>
        {busy ? "Guardando…" : "Vincular"}
      </Button>
    </Card>
  );
}
