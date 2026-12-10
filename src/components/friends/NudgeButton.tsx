"use client";

import { HandWaving, Warning } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { nudgeFriend } from "@/app/(app)/amigos/social-actions";
import type { NudgeState } from "@/lib/nudge";
import { Button } from "@/components/ui/Button";
import { safeAction } from "@/lib/safe-action";

const RETRY = "No pudimos darle el empujón. Inténtalo de nuevo.";

/**
 * "Darle un empujón" on a friend's profile, only while they still have a habit you can see pending
 * today. Once sent (the server allows one per day, by their local day) it stays disabled.
 */
export function NudgeButton({ friendId, firstName, initial }: { friendId: string; firstName: string; initial: NudgeState }) {
  const [state, setState] = useState<NudgeState>(initial);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, start] = useTransition();
  if (state === "none" && !note) return null;

  function send() {
    setNote(null);
    start(async () => {
      const call = await safeAction(() => nudgeFriend(friendId));
      const r = call.ok ? call.value : call;
      if (r.ok) {
        setState("sent");
        setNote({ text: `Le avisamos a ${firstName}.`, error: false });
        return;
      }
      const next = "state" in r ? (r.state as NudgeState | undefined) : undefined;
      if (next) setState(next);
      setNote({ text: r.error || RETRY, error: next !== "sent" });
    });
  }

  const sent = state === "sent";
  return (
    <div className="flex flex-col gap-2">
      {state === "none" ? null : (
        <Button variant="secondary" onClick={send} disabled={sent || busy} aria-describedby={note ? "nudge-note" : undefined}>
          <HandWaving size={20} weight="light" aria-hidden />
          {sent ? "Ya le diste un empujón hoy" : busy ? "Enviando…" : "Darle un empujón"}
        </Button>
      )}
      {note ? (
        <p
          id="nudge-note"
          role={note.error ? "alert" : "status"}
          className="flex items-start gap-1.5 text-small text-muted"
        >
          {note.error ? <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden /> : null}
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
