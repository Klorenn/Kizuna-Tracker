import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatUtc } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACCOUNT_STATE_LABEL, accountState, normalizeSearchQuery } from "@/lib/admin/users";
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

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <AdminNav current="usuarios" />
      <h1 className="text-title text-ink">Usuarios</h1>
      <form method="get" className="mt-4 flex gap-2">
        <input
          type="search"
          name="q"
          minLength={2}
          maxLength={100}
          defaultValue={q ?? rawQ ?? ""}
          placeholder="Usuario, nombre o email"
          aria-label="Buscar usuario"
          className="min-w-0 flex-1 rounded-lg border border-line bg-transparent px-3 py-2 text-body text-ink"
        />
        <button type="submit" className="rounded-lg border border-line px-4 py-2 text-caption text-ink">Buscar</button>
      </form>
      {!q ? <p className="mt-4 text-body text-ink">Escribe al menos 2 caracteres.</p> : null}
      {failed ? <p className="mt-4 text-body text-ink">No se pudo buscar usuarios.</p> : null}
      {q && !failed && rows.length === 0 ? <p className="mt-4 text-body text-ink">Sin resultados.</p> : null}
      <ul className="mt-4 flex flex-col gap-3">
        {rows.map((u) => (
          <li key={u.id}>
            <Link href={`/admin/usuarios/${u.id}`} className="block rounded-xl border border-line p-3">
              <p className="text-body text-ink">
                <span className="font-semibold">@{u.username ?? "sin usuario"}</span>
                {u.display_name ? ` · ${u.display_name}` : ""}
              </p>
              <p className="text-caption text-ink">{u.email ?? "—"}</p>
              <p className="text-caption text-ink">
                Alta {formatUtc(u.created_at)} · Último acceso {formatUtc(u.last_sign_in_at)} ·{" "}
                {ACCOUNT_STATE_LABEL[accountState({ bannedUntil: u.banned_until, deletedAt: u.deleted_at })]}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length >= LIMIT ? <p className="mt-4 text-caption text-ink">Mostrando los primeros 50.</p> : null}
    </main>
  );
}
