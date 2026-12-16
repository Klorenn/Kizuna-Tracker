import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { ReleaseList } from "@/components/ReleaseList";
import { RELEASES } from "@/lib/releases";

export const metadata: Metadata = { title: "Novedades" };

/** Ajustes > Novedades: what changed in each version. The team-only notes stay in the admin panel. */
export default function NovedadesPage() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 pb-10 pt-1">
      <div className="flex flex-col gap-1">
        <OfflineLink href="/perfil/ajustes" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          Ajustes
        </OfflineLink>
        <h1 className="text-display font-semibold text-ink">Novedades</h1>
        <p className="text-body text-muted">Lo que cambió en cada versión de Kizuna.</p>
      </div>
      <ReleaseList releases={RELEASES} />
    </main>
  );
}
