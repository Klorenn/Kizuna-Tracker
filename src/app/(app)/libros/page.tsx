import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/ui/TopBar";
import { localDate } from "@/domain/dates";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser, getViewerProfile } from "@/lib/viewer";
import { loadBookViews } from "./books-data";
import { LibrosView } from "./LibrosView";

export const metadata: Metadata = { title: "Libros" };

export default async function LibrosPage() {
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const profile = await getViewerProfile();
  if (!profile) redirect("/login?error=perfil");

  const view = await loadBookViews(supabase, user.id);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-4">
      <TopBar backHref="/" />
      <h1 className="text-display font-semibold text-ink">Libros</h1>
      <LibrosView books={view} today={localDate(new Date(), profile.timezone)} />
    </main>
  );
}
