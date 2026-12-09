import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdminUser } from "@/lib/client-errors/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  if (!isAdminUser(data?.user?.id, process.env.ADMIN_USER_IDS)) notFound();

  const { count } = await createAdminClient()
    .from("feedback")
    .select("id", { count: "exact", head: true })
    .eq("status", "nuevo");

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <h1 className="text-title text-ink">Admin</h1>
      <ul className="mt-4 flex flex-col gap-3">
        <li>
          <Link href="/admin/reportes" className="block rounded-xl border border-line p-3 text-body text-ink">
            Reportes{typeof count === "number" ? ` (${count} nuevos)` : ""}
          </Link>
        </li>
        <li>
          <Link href="/admin/errores" className="block rounded-xl border border-line p-3 text-body text-ink">
            Errores
          </Link>
        </li>
      </ul>
    </main>
  );
}
