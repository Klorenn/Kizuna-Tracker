"use client";

import { LinkSimple, ShareNetwork } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { createInvite } from "@/app/(app)/amigos/actions";
import { invitePrefetcher } from "@/lib/invite-prefetch";
import { copyLink, shareLink } from "@/lib/share-link";
import { createBrowserClient } from "@/lib/supabase/client";
import { ListRow } from "./ui/ListRow";
import { Toast, useToast } from "./ui/Toast";
import { Button } from "./ui/Button";

type Props =
  | { kind: "invite"; label?: string; variant?: "button" | "row" }
  | { kind: "profile"; url: string; label?: string; icon?: "link" | "share"; variant?: "button" | "row" };

type Invite = { url: string } | null;

// One prefetch per signed-in user, shared by every invite button on the page (Amigos can show several).
const prefetch = invitePrefetcher(() => createInvite(), 5 * 60_000);
async function prefetchInvite() {
  // local session read (no network): keys the cache so another account in this tab never reuses it
  const { data } = await createBrowserClient().auth.getSession();
  return prefetch(data.session?.user.id ?? "anon");
}

/**
 * Web Share API with a copy-to-clipboard fallback; confirms with a short toast. The invite link is
 * fetched on mount (createInvite reuses a live one), so share/clipboard run inside the tap: the Android
 * WebView refuses them after an await. If they still fail, the link shows in a field with "Copiar".
 */
export function ShareProfileButton(props: Props) {
  const [toast, showToast] = useToast();
  const [busy, start] = useTransition();
  const [fallback, setFallback] = useState<string | null>(null);
  const [invite, setInvite] = useState<Invite>(null);
  const field = useRef<HTMLInputElement>(null);
  const isInvite = props.kind === "invite";

  useEffect(() => {
    if (!isInvite) return;
    let live = true;
    prefetchInvite()
      .then((r) => {
        if (live) setInvite(r.ok ? { url: r.url } : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isInvite]);

  async function share(url: string, title: string) {
    const outcome = await shareLink(navigator, url, title);
    if (outcome === "shared" || outcome === "aborted") return setFallback(null);
    if (outcome === "copied") {
      setFallback(null);
      return showToast("Link copiado");
    }
    setFallback(url);
    showToast("No pudimos copiar el link. Cópialo desde aquí abajo.");
  }

  async function copyFallback() {
    if (!fallback) return;
    if (await copyLink(navigator, fallback)) return showToast("Link copiado");
    field.current?.select();
    showToast("Selecciona el link y cópialo a mano.");
  }

  function onClick() {
    if (props.kind === "profile") return void share(props.url, "Mi perfil en Kizuna");
    // the prefetched link: share right now, inside the tap
    if (invite) return void share(invite.url, "Únete a Kizuna");
    // not ready yet (or the prefetch failed): get it, then show it with a copy button
    start(async () => {
      const r = await createInvite();
      if (!r.ok) return showToast(r.error);
      setInvite({ url: r.url });
      setFallback(r.url);
      showToast("Tu link está listo. Cópialo desde aquí abajo.");
    });
  }

  const Icon = props.kind === "profile" && props.icon === "link" ? LinkSimple : ShareNetwork;
  const label = props.label ?? (props.kind === "invite" ? "Invitar con un link" : "Compartir perfil");
  const hint = props.kind === "invite" ? "Envía un link para que se una a Kizuna" : "Envía tu link o cópialo";
  return (
    <div className="flex w-full flex-col">
      {props.variant === "row" ? (
        <ListRow
          icon={<Icon size={20} weight="light" />}
          label={label}
          hint={hint}
          onClick={onClick}
          disabled={busy}
        />
      ) : (
        <Button variant="secondary" disabled={busy} onClick={onClick}>
          <Icon size={20} weight="light" aria-hidden />
          {label}
        </Button>
      )}
      {fallback ? (
        <div className="mt-2 flex items-center gap-2">
          <input
            ref={field}
            readOnly
            value={fallback}
            aria-label="Enlace para copiar"
            onFocus={(e) => e.currentTarget.select()}
            className="h-12 min-w-0 flex-1 rounded-md border border-outline-strong bg-paper px-3 font-mono text-small text-ink"
          />
          <div className="w-28 shrink-0">
            <Button variant="secondary" onClick={copyFallback}>
              Copiar
            </Button>
          </div>
        </div>
      ) : null}
      <Toast message={toast} />
    </div>
  );
}
