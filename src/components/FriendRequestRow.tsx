"use client";

import { Check, Warning, X } from "@phosphor-icons/react";
import { OfflineLink } from "@/components/OfflineLink";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { respondFriendRequest } from "@/app/(app)/amigos/actions";
import { Avatar } from "./ui/Avatar";

export function FriendRequestRow({
  id,
  displayName,
  username,
  avatar = null,
  avatarPreset = null,
}: {
  id: string;
  displayName: string;
  username: string;
  avatar?: string | null;
  avatarPreset?: number | null;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function respond(accept: boolean) {
    start(async () => {
      setError(null);
      const r = await respondFriendRequest(id, accept);
      if (r.ok) router.refresh();
      else setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Avatar name={displayName} src={avatar} preset={avatarPreset} />
        <OfflineLink
          href={`/@${username}`}
          className="flex min-h-11 min-w-0 flex-1 items-center rounded-md focus-visible:outline-offset-[-2px]"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="truncate text-body font-medium text-ink">{displayName}</span>
            <span className="truncate font-mono text-[13px] text-muted">@{username}</span>
          </span>
        </OfflineLink>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          aria-label={`Rechazar a ${displayName}`}
          onClick={() => respond(false)}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-accent px-3 text-small font-medium text-accent transition-colors duration-[120ms] hover:bg-accent-soft disabled:opacity-50"
        >
          <X size={18} weight="light" aria-hidden />
          Rechazar
        </button>
        <button
          type="button"
          disabled={busy}
          aria-label={`Aceptar a ${displayName}`}
          onClick={() => respond(true)}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-3 text-small font-medium text-on-accent transition-colors duration-[120ms] hover:bg-accent-hover disabled:opacity-50"
        >
          <Check size={18} weight="light" aria-hidden />
          Aceptar
        </button>
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-[6px] text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
