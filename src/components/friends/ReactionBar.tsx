"use client";

import { Warning } from "@phosphor-icons/react";
import { useRef, useState, useTransition } from "react";
import { reactToCheckin } from "@/app/(app)/amigos/social-actions";
import { OFFLINE_COPY } from "@/lib/offline-copy";
import { isOffline } from "@/lib/offline-queue";
import {
  applyReaction,
  REACTIONS,
  reactionsLabel,
  reactorsLine,
  settleReaction,
  type ReactionEmoji,
  type ReactionSummary,
  type ReactionSync,
} from "@/lib/reactions";
import { safeAction } from "@/lib/safe-action";

const RETRY = "No pudimos guardar tu reacción. Inténtalo de nuevo.";

/**
 * The four fixed reactions under a friend's check-in. One per viewer: tapping another switches it,
 * tapping yours again removes it. Optimistic: the count moves at once. Only the latest tap's result
 * counts (quick taps never roll back to a stale state); when it fails the bar goes back to the last
 * reaction the server confirmed. Offline: no optimistic change — we say it needs internet.
 */
export function ReactionBar({ checkinId, initial }: { checkinId: string; initial: ReactionSummary }) {
  const [summary, setSummary] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const sync = useRef<ReactionSync>({ seq: 0, confirmed: initial.mine });

  // A fresh server snapshot (back to Amigos, a refresh) wins over the state this mount started
  // with: useState(initial) alone would keep showing the pre-tap reaction forever.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (seenInitial !== initial) {
    setSeenInitial(initial);
    setSummary(initial);
    sync.current = { seq: sync.current.seq, confirmed: initial.mine };
  }

  function pick(emoji: ReactionEmoji) {
    if (isOffline()) {
      setError(OFFLINE_COPY.needsNetwork);
      return;
    }
    const next = summary.mine === emoji ? null : emoji;
    const seq = sync.current.seq + 1;
    sync.current = { ...sync.current, seq };
    setSummary(applyReaction(summary, next));
    setError(null);
    start(async () => {
      const call = await safeAction(() => reactToCheckin(checkinId, next));
      const r = call.ok ? call.value : call;
      const settled = settleReaction(sync.current, seq, r);
      sync.current = settled.sync;
      if (settled.show !== undefined) {
        const show = settled.show;
        setSummary((s) => (s.mine === show ? s : applyReaction(s, show)));
      }
      if (settled.failed) setError((!r.ok && r.error) || RETRY);
    });
  }

  const line = reactorsLine(summary);
  return (
    <div className="flex flex-col gap-1 pt-0.5">
      <div role="group" aria-label="Reacciones" className="-ml-1.5 flex flex-wrap items-center gap-1">
        {REACTIONS.map((emoji) => {
          const count = summary.counts.find((c) => c.emoji === emoji);
          const pressed = summary.mine === emoji;
          return (
            <button
              key={emoji}
              type="button"
              aria-pressed={pressed}
              aria-label={`Reaccionar con ${emoji}${count ? `. ${reactionsLabel(count)}` : ""}`}
              title={count ? reactionsLabel(count) : undefined}
              onClick={() => pick(emoji)}
              className="group -my-1 inline-flex min-h-11 min-w-11 items-center justify-center"
            >
              <span
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[15px] leading-none transition-colors duration-[120ms] ${
                  pressed ? "bg-accent-soft ring-1 ring-inset ring-accent" : count ? "bg-field" : "group-hover:bg-field"
                }`}
              >
                <span aria-hidden>{emoji}</span>
                {count ? <span className="font-mono text-[12px] font-medium text-ink">{count.count}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
      {line ? <p className="text-small text-muted">{line}</p> : null}
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
