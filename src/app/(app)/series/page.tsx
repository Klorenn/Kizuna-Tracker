import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/ui/TopBar";
import { localDate } from "@/domain/dates";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser, getViewerProfile } from "@/lib/viewer";
import { loadMediaViews } from "./media-views-data";
import { SeriesView } from "./SeriesView";

export const metadata: Metadata = { title: "Series y películas" };

export default async function SeriesPage() {
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const profile = await getViewerProfile();
  if (!profile) redirect("/login?error=perfil");

  const view = await loadMediaViews(supabase, user.id);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-4">
      <TopBar backHref="/" />
      <h1 className="text-display font-semibold text-ink">Series y películas</h1>
      <SeriesView media={view} today={localDate(new Date(), profile.timezone)} />
    </main>
  );
}
