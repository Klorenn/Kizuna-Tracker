import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoadFailed } from "@/components/LoadFailed";
import { OfflineLink } from "@/components/OfflineLink";
import { linkedHabitIds } from "@/domain/group-habits";
import { loadHabitCandidates } from "@/lib/group-habits-data";
import { loadGroupDetail, loadMyGroups, loadPublicPreview } from "@/lib/groups-data";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";
import { PublicJoin } from "./PublicJoin";

export const metadata: Metadata = { title: "Grupo" };

export default async function GrupoVistaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const supabase = await createServerClient();

  const member = await loadGroupDetail(id, supabase);
  if (member.ok) redirect(`/grupos/${id}`);
  if (!member.notFound) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
        <OfflineLink href="/grupos/explorar" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-body text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          Explorar grupos
        </OfflineLink>
        <LoadFailed href={`/grupos/${id}/vista`} />
      </main>
    );
  }

  const preview = await loadPublicPreview(id, supabase);
  if (!preview.ok && preview.notFound) notFound();

  const [groups, candidates] = preview.ok
    ? await Promise.all([loadMyGroups(supabase), loadHabitCandidates(user.id, supabase)])
    : [null, null];
  const habitsFailed = preview.ok && (!groups?.ok || !candidates?.ok);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href="/grupos/explorar" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-body text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        Explorar grupos
      </OfflineLink>
      {!preview.ok || habitsFailed ? (
        <LoadFailed href={`/grupos/${id}/vista`} />
      ) : (
        <PublicJoin
          preview={preview.data}
          candidates={candidates?.ok ? candidates.data : []}
          linkedIds={groups?.ok ? [...linkedHabitIds(groups.data)] : []}
        />
      )}
    </main>
  );
}
