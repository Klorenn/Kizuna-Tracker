import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { localDate } from "@/domain/dates";
import { customDraft } from "@/domain/presets";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { Screen } from "../ui";
import { loadHabitDraft } from "./data";
import { DeleteHabitButton } from "./DeleteHabitButton";
import { HabitForm } from "./HabitForm";
import { HabitMissing } from "./HabitMissing";

/** `/habitos/nuevo` */
export function NewHabitScreen() {
  const viewer = useViewer(); // the start day counts from the owner's local today
  return (
    <Screen title="Nuevo hábito" back saved={viewer}>
      {viewer.data ? <HabitForm initial={customDraft()} today={localDate(new Date(), viewer.data.timezone)} /> : null}
    </Screen>
  );
}

/** `/habitos/[id]/editar` */
export function EditHabitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useSaved(["habito-editar", id], (c, u) => loadHabitDraft(c, u, id));
  // the form keeps what it starts with, so it waits for the read behind an old copy; once open, a later read never resets it
  const [ready, setReady] = useState(false);
  if (!ready && saved.data !== undefined && !saved.refreshing) setReady(true);
  const data = ready ? saved.data : undefined;
  return (
    <Screen title="Editar hábito" back={data?.scheduled ? "/" : `/habitos/${id}`} saved={{ ...saved, data }}>
      {data ? (
        <>
          <HabitForm initial={data.draft} habitId={id} quantityLockedReason={data.lockedReason} today={localDate(new Date(), data.timezone)} scheduled={data.scheduled} />
          {/* a waiting habit has no page of its own yet: its delete lives here */}
          {data.scheduled ? <DeleteHabitButton habitId={id} name={data.draft.name} from="habit" /> : null}
        </>
      ) : data === null ? (
        <HabitMissing />
      ) : null}
    </Screen>
  );
}
