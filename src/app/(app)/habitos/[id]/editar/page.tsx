import { frequencyFromRow } from "@/domain/weekdays";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DeleteHabitButton } from "@/components/DeleteHabitButton";
import { HabitForm } from "@/components/HabitForm";
import { TopBar } from "@/components/ui/TopBar";
import { localDate } from "@/domain/dates";
import { toHabitColor } from "@/domain/habit-colors";
import { quantityConfigOf } from "@/domain/today";
import type { HabitDraft, IconKey, PresetKey, Visibility } from "@/domain/presets";
import { habitInOpenChallenge } from "@/lib/habit-challenge-lock";
import { read, readRows } from "@/lib/read";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser, getViewerProfile } from "@/lib/viewer";

const QUANTITY_LOCKED =
  "Este hábito está en un reto: puedes subir la meta, no bajarla ni cambiar la unidad.";

export const metadata: Metadata = { title: "Editar hábito" };

export default async function EditarHabitoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const habit = read(await supabase
    .from("habits")
    .select(
      "id,name,icon,visibility,requires_photo,frequency_type,target_per_week,weekdays,preset,color,log_type,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml,reminder_time,starts_on",
    )
    .eq("id", id)
    .eq("user_id", user.id)
    // live, or still waiting for its start day (stored archived with starts_on)
    .or("archived_at.is.null,starts_on.not.is.null")
    .maybeSingle());
  if (!habit) notFound();
  const scheduled = habit.starts_on !== null;
  const [itemsRes, inChallenge, profile] = await Promise.all([
    supabase
      .from("habit_items")
      .select("label,requires_photo,position")
      .eq("habit_id", id)
      .is("archived_at", null)
      .order("position"),
    // a quantity habit in a live sub-reto of a proposed or active challenge keeps its unit and cannot lower its goal
    habit.log_type === "quantity" ? habitInOpenChallenge(supabase, id) : Promise.resolve(false),
    getViewerProfile(),
  ]);

  const draft: HabitDraft = {
    name: habit.name,
    icon: habit.icon as IconKey,
    frequency: frequencyFromRow(habit),
    requiresPhoto: habit.requires_photo,
    items: readRows(itemsRes).map((i) => ({ label: i.label, requiresPhoto: i.requires_photo })),
    visibility: habit.visibility as Visibility,
    logType: habit.log_type as HabitDraft["logType"],
    preset: habit.preset as PresetKey | null,
    color: toHabitColor(habit.color),
    quantity: quantityConfigOf(habit),
    // "HH:MM:SS" from the database, "HH:MM" in the form
    reminderTime: habit.reminder_time ? habit.reminder_time.slice(0, 5) : null,
    startsOn: habit.starts_on,
  };

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-4">
      <TopBar backHref={scheduled ? "/" : `/habitos/${id}`} />
      <h1 className="text-display font-semibold text-ink">Editar hábito</h1>
      <HabitForm
        initial={draft}
        habitId={id}
        quantityLockedReason={inChallenge ? QUANTITY_LOCKED : null}
        today={localDate(new Date(), profile?.timezone ?? "UTC")}
        scheduled={scheduled}
      />
      {/* a waiting habit has no page of its own yet: its delete lives here */}
      {scheduled ? <DeleteHabitButton habitId={id} name={habit.name} from="habit" /> : null}
    </main>
  );
}
