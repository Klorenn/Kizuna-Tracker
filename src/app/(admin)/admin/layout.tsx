import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNavActive } from "@/components/admin/AdminNavActive";
import { Kanji } from "@/components/brand/Kanji";
import { Avatar } from "@/components/ui/Avatar";
import { ensureAdminPlus } from "@/lib/admin/admin-plus";
import { requireAdmin } from "@/lib/admin/require-admin";
import { avatarMap } from "@/lib/admin/view";
import { createServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Kizuna" },
  robots: { index: false, follow: false },
};

/**
 * Admin dashboard frame: its own route group, so none of the app chrome (bottom nav, service worker,
 * native shell) renders here. Not the gate: every page and action still calls requireAdmin() itself.
 */
export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { userId } = await requireAdmin();
  // an admin always has Plus, also when they open the panel before the app (see ensureAdminPlus)
  await ensureAdminPlus(userId);
  const supabase = await createServerClient();
  const { data: me } = await supabase
    .from("profiles")
    .select("username, first_name, last_name, avatar_path, avatar_updated_at, avatar_preset")
    .eq("id", userId)
    .maybeSingle();
  const name = me ? `${me.first_name} ${me.last_name}`.trim() : "";
  const handle = me?.username ? `@${me.username}` : null;
  const avatar = me ? (avatarMap([{ id: userId, avatar_path: me.avatar_path, avatar_updated_at: me.avatar_updated_at, avatar_preset: me.avatar_preset }]).get(userId) ?? null) : null;
  const label = name || me?.username || "Admin";

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-gradient-to-b from-accent-soft to-surface to-45% px-3 pb-4 pt-5 lg:flex">
        <Brand className="px-3" badge />
        <div className="mt-6 flex-1 overflow-y-auto">
          <AdminNavActive variant="sidebar" />
        </div>
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex items-center gap-3 rounded-lg bg-surface p-2.5 shadow-card ring-1 ring-line">
            <Avatar name={label} src={avatar?.src ?? null} preset={avatar?.preset ?? null} size="M" zoom={false} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-small font-semibold text-ink">{label}</p>
              {handle ? <p className="truncate text-label text-muted">{handle}</p> : null}
              <RoleBadge className="mt-1" />
            </div>
          </div>
          <BackToApp />
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Brand />
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-field py-1 pl-1 pr-3">
              <Avatar name={label} src={avatar?.src ?? null} preset={avatar?.preset ?? null} size="S" zoom={false} />
              <RoleBadge />
            </div>
            <BackToApp short />
          </div>
        </div>
        <AdminNavActive variant="tabs" />
      </header>

      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The app's purple 絆 tile (same as the favicon) plus the wordmark. */
function Brand({ className = "", badge = false }: { className?: string; badge?: boolean }) {
  return (
    <Link href="/admin" aria-label="Kizuna Admin" className={`flex h-10 items-center gap-2.5 ${className}`}>
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-on-accent shadow-card">
        <Kanji width={18} />
      </span>
      <span className="text-[19px] font-semibold tracking-[-0.02em] text-ink">Kizuna</span>
      {badge ? <RoleBadge /> : null}
    </Link>
  );
}

function RoleBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex h-5 w-fit items-center rounded-full bg-accent-soft px-2 text-label font-semibold text-accent ${className}`}>Admin</span>
  );
}

function BackToApp({ short = false }: { short?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={short ? "Volver a la app" : undefined}
      className={`flex items-center justify-center gap-2 rounded-md border border-outline-strong bg-surface text-small font-medium text-ink transition-colors duration-[120ms] hover:bg-field ${
        short ? "size-10" : "h-10 px-3"
      }`}
    >
      <ArrowLeft size={18} weight="regular" aria-hidden />
      {short ? null : "Volver a la app"}
    </Link>
  );
}
