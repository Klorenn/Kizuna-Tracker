import { CaretLeft, CaretRight, MagnifyingGlass, UserCircleDashed, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminShell, Alert, Badge, CapNote, Empty, UserAvatar, When } from "@/components/admin/ui";
import { fetchListedProfiles } from "@/lib/admin/avatars";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACCOUNT_STATE_LABEL, USERS_PAGE_SIZE, accountState, normalizeSearchQuery, pageCount, parsePage } from "@/lib/admin/users";
import { accountStateTone, formatDay } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuarios", robots: { index: false, follow: false } };

const SEARCH_LIMIT = 50;

type UserRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  email: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  banned_until: string | null;
  deleted_at: string | null;
  total?: number;
};

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();

  const sp = await searchParams;
  const q = normalizeSearchQuery(sp.q);
  const rawQ = Array.isArray(sp.q) ? sp.q[0] : sp.q;

  const page = parsePage(sp.page);
  const shortQuery = !q && typeof rawQ === "string" && rawQ.trim().length > 0;

  let rows: UserRow[] = [];
  let total = 0;
  let failed = false;
  if (q) {
    const { data, error } = await createAdminClient().rpc("admin_search_users", { p_query: q });
    if (error) failed = true;
    else rows = data ?? [];
  } else {
    const { data, error } = await createAdminClient().rpc("admin_list_users", {
      p_limit: USERS_PAGE_SIZE,
      p_offset: (page - 1) * USERS_PAGE_SIZE,
    });
    if (error) failed = true;
    else {
      rows = data ?? [];
      total = rows[0]?.total ?? 0;
    }
  }
  const { avatars, hidden } = await fetchListedProfiles(createAdminClient(), rows.map((r) => r.id));
  const pages = pageCount(total, USERS_PAGE_SIZE);
  const now = Date.now();

  return (
    <AdminShell title="Usuarios" description="Todas las cuentas, de la más nueva a la más antigua. Busca para ir directo a una.">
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

      {shortQuery ? <p className="text-small text-muted">Escribe al menos 2 caracteres para buscar. Mientras, aquí están todas las cuentas.</p> : null}
      {failed ? <Alert tone="error">{q ? "No se pudo buscar usuarios." : "No se pudo leer la lista de usuarios."}</Alert> : null}
      {!failed && q ? (
        <p className="text-small text-muted" aria-live="polite">
          {rows.length === 1 ? "1 resultado" : `${rows.length} resultados`} para «{q}»{" "}
          <Link href="/admin/usuarios" className="font-medium text-accent">
            Ver todos
          </Link>
        </p>
      ) : null}
      {!failed && !q && total > 0 ? (
        <p className="text-small text-muted">
          {total.toLocaleString("es")} {total === 1 ? "usuario" : "usuarios"}
          {pages > 1 ? `, página ${page} de ${pages}` : ""}
        </p>
      ) : null}
      {q && !failed && rows.length === 0 ? (
        <Empty icon={<UserCircleDashed size={22} />} title="Sin resultados." hint="Prueba con otra parte del nombre o del email." />
      ) : null}
      {!q && !failed && rows.length === 0 ? (
        page > 1 ? (
          <Empty icon={<UsersThree size={22} />} title="Esta página está vacía." hint="Vuelve a la primera página." />
        ) : (
          <Empty icon={<UsersThree size={22} />} title="Todavía no hay usuarios." />
        )
      ) : null}

      {rows.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2" aria-label={q ? "Resultados" : "Usuarios"}>
          {rows.map((u) => {
            const state = accountState({ bannedUntil: u.banned_until, deletedAt: u.deleted_at });
            return (
              <li key={u.id}>
                <Link
                  href={`/admin/usuarios/${u.id}`}
                  className="flex h-full items-center gap-3 rounded-lg border border-line bg-surface p-4 shadow-card transition-colors duration-[120ms] hover:border-outline-strong"
                >
                  <UserAvatar name={u.display_name || u.username || "?"} src={avatars.get(u.id)?.src} preset={avatars.get(u.id)?.preset} />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 truncate text-body font-semibold text-ink">@{u.username ?? "sin usuario"}</p>
                      <Badge tone={accountStateTone(state)}>{ACCOUNT_STATE_LABEL[state]}</Badge>
                      {hidden.has(u.id) ? <Badge tone="neutral">Oculta por admin</Badge> : null}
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
      {q && rows.length >= SEARCH_LIMIT ? <CapNote>Mostrando los primeros 50.</CapNote> : null}
      {!q && !failed && (page > 1 || pages > 1) ? <Pager page={page} pages={pages} /> : null}
    </AdminShell>
  );
}

function Pager({ page, pages }: { page: number; pages: number }) {
  const link = "inline-flex h-11 items-center gap-1 rounded-md border border-outline-strong px-4 text-body font-medium text-ink transition-colors duration-[120ms] hover:bg-field";
  const off = "inline-flex h-11 items-center gap-1 rounded-md border border-line px-4 text-body font-medium text-muted opacity-60";
  const prev = page > 1 ? `/admin/usuarios?page=${Math.min(page - 1, pages)}` : null;
  const next = page < pages ? `/admin/usuarios?page=${page + 1}` : null;
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3">
      {prev ? (
        <Link href={prev} rel="prev" className={link}>
          <CaretLeft size={18} weight="light" aria-hidden />
          Anterior
        </Link>
      ) : (
        <span aria-disabled="true" className={off}>
          <CaretLeft size={18} weight="light" aria-hidden />
          Anterior
        </span>
      )}
      <span className="text-small text-muted">
        {Math.min(page, pages)} / {pages}
      </span>
      {next ? (
        <Link href={next} rel="next" className={link}>
          Siguiente
          <CaretRight size={18} weight="light" aria-hidden />
        </Link>
      ) : (
        <span aria-disabled="true" className={off}>
          Siguiente
          <CaretRight size={18} weight="light" aria-hidden />
        </span>
      )}
    </nav>
  );
}
