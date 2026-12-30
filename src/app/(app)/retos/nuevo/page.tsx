import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { ChallengeForm } from "@/components/ChallengeForm";
import { Card } from "@/components/ui/Card";
import { ButtonLink } from "@/components/ui/Button";
import { createServerClient } from "@/lib/supabase/server";
import { loadNewChallenge, newChallengeView } from "./nuevo-data";

export const metadata: Metadata = { title: "Nuevo reto" };

export default async function NuevoRetoPage({
  searchParams,
}: {
  searchParams: Promise<{ habito?: string; amigo?: string; reto?: string }>;
}) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/bienvenida");

  const data = await loadNewChallenge(supabase, user.id);
  const { friends, openTerms } = data;
  const { addMode, fromHabit, fromFriend, back, title, options } = newChallengeView(data, await searchParams);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href={back.href} className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        {back.label}
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">
        {title}
      </h1>

      {fromHabit?.visibility === "private" ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">
            Este hábito es solo para ti. Cámbialo a Amigos o Público para retar.
          </p>
          <ButtonLink variant="secondary" href={`/habitos/${fromHabit.id}`}>
            Cambiar visibilidad
          </ButtonLink>
        </Card>
      ) : friends.length === 0 ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">Solo puedes retar a tus amigos. Agrega a alguien primero.</p>
          <ButtonLink variant="secondary" href="/amigos">
            Ir a Amigos
          </ButtonLink>
          <ButtonLink variant="secondary" href="/retos/practica">
            Probar un reto solo
          </ButtonLink>
        </Card>
      ) : options.length === 0 ? (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-body text-ink">
            Necesitas un hábito visible para tus amigos (Amigos o Público) para crear un reto.
          </p>
          <ButtonLink variant="secondary" href="/habitos/nuevo">
            Crear hábito
          </ButtonLink>
        </Card>
      ) : (
        <ChallengeForm
          key={addMode ? addMode.terms.id : "nuevo"}
          friends={friends}
          habits={options}
          initialHabitId={fromHabit?.id ?? null}
          habitLocked={Boolean(fromHabit)}
          initialRivalId={fromFriend?.id ?? null}
          openTerms={openTerms}
          initialMode={addMode ? "sub" : "new"}
          initialChallengeId={addMode?.terms.id ?? null}
        />
      )}
    </main>
  );
}
