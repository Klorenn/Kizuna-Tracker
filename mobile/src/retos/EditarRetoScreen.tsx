import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useSaved } from "../data/use-saved";
import { Screen } from "../ui";
import { ChallengeEditForm } from "./ChallengeEditForm";
import { editar } from "./load";
import { ChallengeGone, useGoTo } from "./parts";

export function EditarRetoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useSaved(["retos", id, "editar"], editar(id));
  const goTo = useGoTo();
  const edit = saved.data;
  // the web sends you back when this challenge is not yours to change
  const away = edit && !edit.form ? edit.back : null;
  useEffect(() => {
    if (away) goTo(away);
  }, [away, goTo]);
  return (
    <Screen title="Editar reto" back={edit?.back ?? "/retos"} saved={saved}>
      {edit === null ? <ChallengeGone /> : null}
      {/* the form starts over when a fresh read finds other terms than the saved copy: never save old ones */}
      {edit?.form ? <ChallengeEditForm key={JSON.stringify(edit.form)} {...edit.form} /> : null}
    </Screen>
  );
}
