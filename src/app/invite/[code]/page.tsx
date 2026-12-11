import type { Metadata } from "next";
import { acceptInviteAction } from "@/app/(app)/amigos/actions";
import { Avatar } from "@/components/ui/Avatar";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { avatarUrl } from "@/lib/avatar";
import { INVITE_ERRORS, INVITE_GENERIC } from "@/lib/invites";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";
import { PlatformStep } from "./PlatformStep";

export const metadata: Metadata = { title: "Invitación", robots: { index: false, follow: false } };

type Inviter = {
  username: string;
  displayName: string;
  avatarPath?: string | null;
  avatarPreset?: number | null;
};

const CODE_SHAPE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Who invited you, for someone who lands here with no account and no session. The invite_preview
 * RPC needs a signed-in caller, so this reads the same public preview fields (username, display
 * name, avatar) with the service client, server-side only, and only for a live code.
 */
async function anonInviter(code: string): Promise<Inviter | null> {
  if (!CODE_SHAPE.test(code)) return null;
  try {
    const admin = createAdminClient();
    const { data: invite } = await admin
      .from("invites")
      .select("inviter_id")
      .eq("code", code)
      .gt("expires_at", new Date().toISOString())
      .lt("uses", 20)
      .maybeSingle();
    if (!invite?.inviter_id) return null;
    const { data: p } = await admin
      .from("profiles")
      .select("username,display_name,avatar_path,avatar_preset")
      .eq("id", invite.inviter_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!p || !p.username) return null;
    return { username: p.username, displayName: p.display_name ?? p.username, avatarPath: p.avatar_path, avatarPreset: p.avatar_preset };
  } catch {
    return null;
  }
}

/**
 * GET only shows who invited you. Accepting is a POST server action (Origin-checked by
 * Next), so a link on another site can never make a logged-in user friends with anyone.
 *
 * No account yet: create one first (the invite rides along as the post-signup return), then the
 * platform step on this same page asks iPhone or Android — Android goes to /beta as a tester.
 */
export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams?: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  const { error } = (await searchParams) ?? {};
  const failure = error ? (INVITE_ERRORS[error] ?? INVITE_GENERIC) : null;
  const viewer = await getSessionUser();

  if (!viewer) {
    const inviter = await anonInviter(code);
    const back = encodeURIComponent(`/invite/${code}`);
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5 py-8">
        <Card>
          <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
            {inviter ? (
              <>
                <Avatar name={inviter.displayName} size="L" src={avatarUrl(inviter.avatarPath ?? null)} preset={inviter.avatarPreset} />
                <div className="flex flex-col gap-1">
                  <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">{inviter.displayName}</p>
                  <p className="text-small text-muted">@{inviter.username}</p>
                </div>
                <p className="text-body text-muted">Te invitó a ser su amigo en Kizuna.</p>
              </>
            ) : (
              <p className="text-body text-muted">Te invitaron a ser amigo en Kizuna.</p>
            )}
            {failure ? (
              <p role="alert" className="text-small text-ink">
                {failure}
              </p>
            ) : null}
            <div className="flex w-full flex-col gap-2">
              <ButtonLink href={`/registro?next=${back}`}>Crear mi cuenta</ButtonLink>
              <ButtonLink href={`/login?next=${back}`} variant="ghost">
                Ya tengo cuenta
              </ButtonLink>
            </div>
            <p className="text-small text-muted">Primero creas tu cuenta; después te preguntamos si usas iPhone o Android para instalar la app.</p>
          </div>
        </Card>
      </main>
    );
  }

  const supabase = await createServerClient();
  const { data: preview } = await supabase.rpc("invite_preview", { p_code: code });
  const inviter = preview as Inviter | null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5 py-8">
      <Card>
        {inviter ? (
          <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
            <Avatar
              name={inviter.displayName}
              size="L"
              src={avatarUrl(inviter.avatarPath ?? null)}
              preset={inviter.avatarPreset}
            />
            <div className="flex flex-col gap-1">
              <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">{inviter.displayName}</p>
              <p className="text-small text-muted">@{inviter.username}</p>
            </div>
            <p className="text-body text-muted">Te invitó a ser su amigo en Kizuna.</p>
            {failure ? (
              <p role="alert" className="text-small text-ink">
                {failure}
              </p>
            ) : null}
            <PlatformStep code={code}>
              <form action={acceptInviteAction.bind(null, code)} className="flex w-full flex-col gap-2">
                <Button type="submit">Aceptar invitación</Button>
                <ButtonLink href="/amigos" variant="ghost">
                  Ahora no
                </ButtonLink>
              </form>
            </PlatformStep>
          </div>
        ) : (
          <EmptyState
            title="No pudimos usar esta invitación"
            body={failure ?? "La invitación no existe o ya venció."}
            action={
              <ButtonLink href="/amigos" className="w-auto!">
                Ir a Amigos
              </ButtonLink>
            }
          />
        )}
      </Card>
    </main>
  );
}
