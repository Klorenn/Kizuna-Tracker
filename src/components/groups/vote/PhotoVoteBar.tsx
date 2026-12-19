"use client";

/**
 * PhotoVoteBar: O/X votes on a group photo. The owner sees the counts and cannot vote.
 * Other members vote O or X while the 24-hour window is open, and may change the vote.
 * Groups need internet: a tap calls `assertOnline` first.
 */
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { faltanAprobacionesCopy, photoVoteState, type PhotoVote } from "@/domain/group-photo-votes";
import type { GroupActions, GroupResult } from "@/lib/groups-contract";
import { assertOnline } from "@/lib/offline-copy";
import { createRunner } from "../detail/group-logic";
import { ErrorLine } from "../detail/parts";

export function PhotoVoteBar({
  groupId,
  checkinId,
  ownerName,
  oCount,
  xCount,
  myVote,
  approvalsNeeded,
  windowOpen,
  isOwner,
  archived,
  votePhoto,
}: {
  groupId: string;
  checkinId: string;
  ownerName: string;
  oCount: number;
  xCount: number;
  myVote: PhotoVote | null;
  approvalsNeeded: number;
  windowOpen: boolean;
  isOwner: boolean;
  archived: boolean;
  votePhoto?: GroupActions["votePhoto"];
}) {
  const [runner] = useState(createRunner);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<PhotoVote | null>(myVote);
  const [seenVote, setSeenVote] = useState(myVote);
  if (seenVote !== myVote) {
    setSeenVote(myVote);
    setMine(myVote);
  }
  const state = photoVoteState({ oCount, approvalsNeeded, windowOpen, isOwner });
  const canVote = Boolean(votePhoto) && !isOwner && windowOpen && !archived;

  async function cast(vote: PhotoVote) {
    if (!votePhoto || runner.busy()) return;
    if (!assertOnline(setError)) return;
    setPending(true);
    setError(null);
    const r: GroupResult | null = await runner.run(() => votePhoto(groupId, checkinId, vote));
    setPending(false);
    if (!r) return;
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setMine(vote);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {canVote ? (
          <>
            <Button
              variant={mine === "o" ? "primary" : "secondary"}
              className="h-11! w-auto! min-w-11 px-4"
              disabled={pending}
              aria-pressed={mine === "o"}
              aria-label={`O, aprobar foto de ${ownerName}`}
              onClick={() => void cast("o")}
            >
              O
            </Button>
            <Button
              variant={mine === "x" ? "primary" : "secondary"}
              className="h-11! w-auto! min-w-11 px-4"
              disabled={pending}
              aria-pressed={mine === "x"}
              aria-label={`X, no aprobar foto de ${ownerName}`}
              onClick={() => void cast("x")}
            >
              X
            </Button>
          </>
        ) : null}
        <p className="text-small text-ink">
          O {oCount} · X {xCount}
        </p>
      </div>
      {!state.counts && state.missing > 0 ? (
        <p className="text-small text-muted">{faltanAprobacionesCopy(state.missing)}</p>
      ) : null}
      {error ? <ErrorLine>{error}</ErrorLine> : null}
    </div>
  );
}
