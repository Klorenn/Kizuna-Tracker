import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OfflineLink } from "@/components/OfflineLink";
import { ChallengeEditForm } from "@/components/ChallengeEditForm";
import { createServerClient } from "@/lib/supabase/server";
import { loadChallengeEdit } from "./editar-data";

export const metadata: Metadata = { title: "Editar reto" };

export default async function EditarRetoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/bienvenida");

  const edit = await loadChallengeEdit(supabase, user.id, id);
  if (!edit) notFound();
  const { back, backLabel, form } = edit;
  if (!form) redirect(back);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href={back} className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        {backLabel}
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">Editar reto</h1>
      <ChallengeEditForm {...form} />
    </main>
  );
}
