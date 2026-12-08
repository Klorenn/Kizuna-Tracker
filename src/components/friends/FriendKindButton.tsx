"use client";

import { Check, UsersThree } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setFriendKind } from "@/app/u/[username]/actions";
import { FRIEND_KIND_LABEL, FRIEND_KINDS, type FriendKind } from "@/domain/friend-kind";
import { Sheet } from "@/components/ui/Sheet";

/** The relationship pill. Opens the list of labels; only this person sees the choice. */
export function FriendKindButton({ friendId, kind }: { friendId: string; kind: FriendKind }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(kind);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();

  function choose(next: FriendKind) {
    if (next === current) {
      setOpen(false);
      return;
    }
    start(async () => {
      setError(null);
      const r = await setFriendKind(friendId, next);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setCurrent(next);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 inline-flex h-6 items-center gap-1 rounded-full bg-field px-2.5 text-small font-medium text-ink"
      >
        <UsersThree size={14} weight="light" aria-hidden />
        {FRIEND_KIND_LABEL[current]}
      </button>
      <Sheet open={open} title="Qué es para ti" onClose={() => setOpen(false)}>
        <p className="text-small text-muted">Solo tú ves esta etiqueta.</p>
        <div className="flex flex-col">
          {FRIEND_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              disabled={busy}
              onClick={() => choose(k)}
              className="flex h-11 items-center gap-3 text-left text-body text-ink"
            >
              <span className="flex-1">{FRIEND_KIND_LABEL[k]}</span>
              {current === k ? <Check size={18} weight="light" aria-hidden /> : null}
            </button>
          ))}
        </div>
        {error ? (
          <p role="alert" className="text-small text-ink">
            {error}
          </p>
        ) : null}
      </Sheet>
    </>
  );
}
