import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HabitForm } from "@/components/HabitForm";
import { TopBar } from "@/components/ui/TopBar";
import { localDate } from "@/domain/dates";
import { customDraft } from "@/domain/presets";
import { getViewer, viewerMissingDestination } from "@/lib/viewer";

export const metadata: Metadata = { title: "Nuevo hábito" };

export default async function NuevoHabitoPage() {
  // the start day picker counts from the owner's local today
  const viewer = await getViewer();
  if (!viewer) redirect(await viewerMissingDestination());
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-4">
      <TopBar backHref="/" />
      <h1 className="text-display font-semibold text-ink">Nuevo hábito</h1>
      <HabitForm initial={customDraft()} today={localDate(new Date(), viewer.timezone)} />
    </main>
  );
}
