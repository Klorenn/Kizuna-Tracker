import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";
import { ClosePractice, PracticeForm } from "./PracticeForm";
import { loadPractice } from "./practica-data";

export const metadata: Metadata = { title: "Práctica" };

export default async function PracticePage() {
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const { habits, open } = await loadPractice(await createServerClient(), user.id);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-8">
      <OfflineLink href="/retos" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        Retos
      </OfflineLink>
      <h1 className="text-[44px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Práctica</h1>
      <p className="text-body text-muted">
        Un reto contra ti, para probar qué pasa si no cumples, sin un amigo. No entra en Deudas. Dura de 1 a 4 semanas y cuenta esta semana.
      </p>
      {open ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body font-medium text-ink">{open.name}</p>
          <p className="text-small text-ink">{open.line}</p>
          <p className="text-small text-muted">Esto es un ensayo. No entra en Deudas.</p>
          <ClosePractice id={open.id} />
        </Card>
      ) : habits.length === 0 ? (
        <Card className="p-4">
          <p className="text-body text-ink">Crea un hábito primero. Puede ser privado.</p>
        </Card>
      ) : (
        <PracticeForm habits={habits} />
      )}
    </main>
  );
}
