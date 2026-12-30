import { Plus } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { ChallengeCard } from "@/components/ChallengeCard";
import { RetosGruposSwitch } from "@/components/groups/RetosGruposSwitch";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ButtonLink } from "@/components/ui/Button";
import { ClosePractice } from "./practica/PracticeForm";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";
import { loadRetos } from "./retos-data";

export const metadata: Metadata = { title: "Retos" };

export default async function RetosPage() {
  const viewer = await getSessionUser();
  if (!viewer) redirect("/bienvenida");
  const { active, proposed, done, practice } = await loadRetos(await createServerClient(), viewer.id);
  const count = active.length + proposed.length + done.length;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <RetosGruposSwitch current="retos" />
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-[44px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Retos</h1>
        <OfflineLink
          href="/retos/nuevo"
          aria-label="Nuevo reto"
          className="flex size-11 shrink-0 items-center justify-center"
        >
          <span className="flex size-10 items-center justify-center rounded-full border-[1.5px] border-accent text-accent">
            <Plus size={20} weight="light" aria-hidden />
          </span>
        </OfflineLink>
      </div>

      {count === 0 ? (
        <Card>
          <EmptyState
            title="Aún no tienes retos"
            body="Rétate con un amigo a cumplir un hábito y decidan qué se juegan, o nada."
            action={
              <span className="flex flex-col gap-2">
                <ButtonLink href="/retos/nuevo">Nuevo reto</ButtonLink>
                {practice ? null : (
                  <ButtonLink variant="secondary" href="/retos/practica">
                    Probar un reto solo
                  </ButtonLink>
                )}
              </span>
            }
          />
        </Card>
      ) : null}

      {/* Activos first: the live match is the decision; proposals and practice sit below. */}
      {active.length > 0 ? (
        <>
          <SectionHeader label="Activos" />
          {active.map((c) => (
            <ChallengeCard key={c.id} data={c} />
          ))}
        </>
      ) : null}
      {proposed.length > 0 ? (
        <>
          <SectionHeader label="Propuestos" action={String(proposed.length)} />
          {proposed.map((c) => (
            <ChallengeCard key={c.id} data={c} />
          ))}
        </>
      ) : null}

      {practice ? (
        <Card className="flex flex-col gap-1 p-4">
          <p className="text-small font-medium text-accent">Práctica</p>
          <p className="text-body font-medium text-ink">{practice.name}</p>
          <p className="text-small text-ink">{practice.line}</p>
          <p className="text-small text-muted">Esto es un ensayo. No entra en Deudas.</p>
          <ButtonLink variant="secondary" href="/retos/practica">
            Ver la práctica
          </ButtonLink>
          <ClosePractice id={practice.id} />
        </Card>
      ) : null}

      {done.length > 0 ? (
        <>
          <SectionHeader label="Terminados" />
          {done.map((c) => (
            <ChallengeCard key={c.id} data={c} />
          ))}
        </>
      ) : null}

      {count > 0 ? (
        <OfflineLink href="/deudas" className="py-2 text-center text-body text-accent">
          Ver deudas
        </OfflineLink>
      ) : null}
    </main>
  );
}
