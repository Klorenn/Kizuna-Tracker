import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { redirect } from "next/navigation";
import { DeleteHabitButton } from "@/components/DeleteHabitButton";
import { HabitIcon } from "@/components/habit-icon";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { IconKey } from "@/domain/presets";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";
import { RestoreButton } from "./RestoreButton";

export const metadata: Metadata = { title: "Hábitos archivados" };

export default async function ArchivedHabitsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("habits")
    .select("id,name,icon")
    .eq("user_id", user.id)
    .not("archived_at", "is", null)
    // a habit waiting for its start day is stored archived too: it lives in Hoy > Programados, not here
    .is("starts_on", null)
    .order("archived_at", { ascending: false });
  const habits = data ?? [];

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-8">
      <OfflineLink href="/" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        Hoy
      </OfflineLink>
      <h1 className="text-[44px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Archivados</h1>
      {error ? (
        <Card>
          <EmptyState title="No pudimos cargar tus archivados" body="Inténtalo de nuevo en unos minutos." />
        </Card>
      ) : habits.length === 0 ? (
        <Card>
          <EmptyState title="No hay hábitos archivados" body="Cuando archives uno, queda acá con su historial." />
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {habits.map((h) => (
            <li key={h.id}>
              <Card className="flex items-center gap-3 p-4">
                <HabitIcon name={h.icon as IconKey} />
                <p className="min-w-0 flex-1 truncate text-body font-medium text-ink">{h.name}</p>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <RestoreButton id={h.id} name={h.name} />
                  <DeleteHabitButton habitId={h.id} name={h.name} from="archived" compact />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
