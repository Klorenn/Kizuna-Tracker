import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNavActive } from "@/components/admin/AdminNavActive";
import { Kanji } from "@/components/brand/Kanji";
import { Avatar } from "@/components/ui/Avatar";
import { ensureAdminPlus } from "@/lib/admin/admin-plus";
import { requireAdmin } from "@/lib/admin/require-admin";
import { parseAdminStats } from "@/lib/admin/stats";
import { avatarMap } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";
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
  const attention = await attentionCounts();

  return (
    // a paper veil over the chosen background: tables and figures stay readable over a photo or a print.
    // overflow-x-clip: the phone tab bar must not drag the panel sideways. clip, unlike hidden, does not
    // turn this root into a scroll container (that used to unpin the desktop rail on long pages).
    // lg: the shell is the viewport and only the main column scrolls, so the rail stays put.
    // one main column (header + page) so the desktop grid is always aside | content, never four loose cells.
    <div
      data-admin-shell=""
      className="min-h-dvh overflow-x-clip bg-[color-mix(in_srgb,var(--color-paper)_82%,transparent)] lg:fixed lg:inset-0 lg:grid lg:h-dvh lg:grid-cols-[16rem_minmax(0,1fr)] lg:overflow-hidden"
    >
      <aside className="hidden h-dvh flex-col border-r border-line bg-gradient-to-b from-accent-soft to-surface to-45% px-3 pb-4 pt-5 lg:flex">
        <Brand className="px-3" badge />
        <div className="mt-6 flex-1 overflow-y-auto">
          <AdminNavActive variant="sidebar" attention={attention} />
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

      <div className="flex min-h-0 min-w-0 flex-col lg:overflow-y-auto">
        <header className="sticky top-0 z-20 border-b border-line bg-paper px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <Brand badge />
            <BackToApp short />
          </div>
        </header>

        <div className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      </div>

      {/* phones: the sections live in a bottom bar, like the app's own tabs */}
      <div className="lg:hidden">
        <AdminNavActive variant="tabs" attention={attention} />
      </div>
    </div>
  );
}

/** The app's purple 絆 tile (same as the favicon) plus the wordmark. */
function Brand({ className = "", badge = false }: { className?: string; badge?: boolean }) {
  return (
    <Link href="/admin" aria-label="Kizuna Admin" className={`flex h-10 min-w-0 items-center gap-2.5 ${className}`}>
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-on-accent shadow-card">
        <Kanji width={18} />
      </span>
      <span className="truncate text-[19px] font-semibold tracking-[-0.02em] text-ink">Kizuna</span>
      {badge ? <RoleBadge className="shrink-0" /> : null}
    </Link>
  );
}

function RoleBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex h-5 w-fit items-center rounded-full bg-accent-soft px-2 text-label font-semibold text-accent ${className}`}>Admin</span>
  );
}

/** Open reports and errors from the last day. A failed read hides the badges; the pages still load on their own. */
async function attentionCounts() {
  try {
    const { data, error } = await createAdminClient().rpc("admin_stats");
    if (error) return undefined;
    const stats = parseAdminStats(data);
    if (!stats) return undefined;
    return { reportes: stats.feedbackNew, errores: stats.errors24h };
  } catch {
    return undefined;
  }
}

function BackToApp({ short = false }: { short?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={short ? "Volver a la app" : undefined}
      className={`flex shrink-0 items-center justify-center gap-1.5 text-small font-medium text-ink transition-colors duration-[120ms] hover:bg-line ${
        short ? "h-10 rounded-full bg-field pl-3 pr-4" : "h-10 rounded-md border border-outline-strong bg-surface px-3 hover:bg-field"
      }`}
    >
      <ArrowLeft size={18} weight="regular" aria-hidden />
      {short ? "App" : "Volver a la app"}
    </Link>
  );
}
