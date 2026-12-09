import { CaretRight, MagnifyingGlass, UserCircleDashed, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminShell, Alert, Badge, CapNote, Empty, Initial, When } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACCOUNT_STATE_LABEL, accountState, normalizeSearchQuery } from "@/lib/admin/users";
import { accountStateTone, formatDay, initialOf } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuarios", robots: { index: false, follow: false } };

const LIMIT = 50;

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();

  const sp = await searchParams;
  const q = normalizeSearchQuery(sp.q);
  const rawQ = Array.isArray(sp.q) ? sp.q[0] : sp.q;

  let rows: {
    id: string;
    username: string | null;
    display_name: string | null;
    email: string | null;
    created_at: string | null;
    last_sign_in_at: string | null;
    banned_until: string | null;
    deleted_at: string | null;
  }[] = [];
  let failed = false;
  if (q) {
    const { data, error } = await createAdminClient().rpc("admin_search_users", { p_query: q });
    if (error) failed = true;
    else rows = data ?? [];
  }
  const now = Date.now();

  return (
    <AdminShell current="usuarios" title="Usuarios" description="Busca una cuenta para ver su actividad, regalarle Plus o suspenderla.">
      <form method="get" role="search" className="flex gap-2">
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-md border border-outline-strong bg-surface px-3 transition-[border-color,box-shadow] duration-[120ms] focus-within:border-accent focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)]">
          <MagnifyingGlass size={20} aria-hidden className="shrink-0 text-muted" />
          <input
            type="search"
            name="q"
            minLength={2}
            maxLength={100}
            defaultValue={q ?? rawQ ?? ""}
            placeholder="Usuario, nombre o email"
            aria-label="Buscar usuario"
            className="h-full min-w-0 flex-1 bg-transparent text-body text-ink caret-accent outline-none placeholder:text-muted"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-12 shrink-0 items-center rounded-md bg-accent px-5 text-body font-medium text-on-accent transition-colors duration-[120ms] hover:bg-accent-hover"
        >
          Buscar
        </button>
      </form>

      {!q ? <Empty icon={<UsersThree size={22} />} title="Escribe al menos 2 caracteres." hint="Busca por @usuario, nombre o email." /> : null}
      {failed ? <Alert tone="error">No se pudo buscar usuarios.</Alert> : null}
      {q && !failed && rows.length === 0 ? (
        <Empty icon={<UserCircleDashed size={22} />} title="Sin resultados." hint="Prueba con otra parte del nombre o del email." />
      ) : null}

      {rows.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Resultados">
          {rows.map((u) => {
            const state = accountState({ bannedUntil: u.banned_until, deletedAt: u.deleted_at });
            return (
              <li key={u.id}>
                <Link
                  href={`/admin/usuarios/${u.id}`}
                  className="flex h-full items-center gap-3 rounded-lg border border-line bg-surface p-4 shadow-card transition-colors duration-[120ms] hover:border-outline-strong"
                >
                  <Initial letter={initialOf(u.username, u.display_name)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 truncate text-body font-semibold text-ink">@{u.username ?? "sin usuario"}</p>
                      <Badge tone={accountStateTone(state)}>{ACCOUNT_STATE_LABEL[state]}</Badge>
                    </div>
                    {u.display_name ? <p className="truncate text-small text-ink">{u.display_name}</p> : null}
                    <p className="truncate text-small text-muted">{u.email ?? "—"}</p>
                    <p className="mt-1 text-label text-muted">
                      Alta {formatDay(u.created_at)}, último acceso <When iso={u.last_sign_in_at} now={now} />
                    </p>
                  </div>
                  <CaretRight size={18} weight="light" aria-hidden className="shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {rows.length >= LIMIT ? <CapNote>Mostrando los primeros 50.</CapNote> : null}
    </AdminShell>
  );
}
