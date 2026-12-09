import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNavActive } from "@/components/admin/AdminNavActive";
import { requireAdmin } from "@/lib/admin/require-admin";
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
  const supabase = await createServerClient();
  const { data: me } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
  const handle = me?.username ? `@${me.username}` : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 pb-4 pt-5 lg:flex">
        <Brand className="px-3" />
        <div className="mt-6 flex-1 overflow-y-auto">
          <AdminNavActive variant="sidebar" />
        </div>
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          {handle ? (
            <p className="truncate px-3 text-small text-muted" title="Sesión iniciada">
              {handle}
            </p>
          ) : null}
          <BackToApp className="px-3" />
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Brand />
          <BackToApp short />
        </div>
        <AdminNavActive variant="tabs" />
      </header>

      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Brand({ className = "" }: { className?: string }) {
  return (
    <Link href="/admin" className={`flex h-10 items-center gap-2 ${className}`}>
      <span className="text-[19px] font-semibold tracking-[-0.02em] text-ink">Kizuna</span>
      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-label font-semibold text-accent">Admin</span>
    </Link>
  );
}

function BackToApp({ short = false, className = "" }: { short?: boolean; className?: string }) {
  return (
    <Link
      href="/"
      className={`flex h-10 items-center gap-2 rounded-md text-small font-medium text-muted transition-colors duration-[120ms] hover:text-ink ${className}`}
    >
      <ArrowLeft size={18} weight="light" aria-hidden />
      {short ? "App" : "Volver a la app"}
    </Link>
  );
}
