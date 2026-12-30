import { existingChallengeMessage } from "@/lib/challenge-form";
import { useOpen } from "../nav/open-path";
import { FieldNote, TextButton } from "../ui";
import { NoteBox, useGoTo } from "./parts";

/** "Ya tienes un reto con @x", a way into it and, when this person can add, a way to a sub-reto. */
export function ExistingChallengeNotice({ username, challengeId, canAdd = false }: { username: string | null; challengeId: string | null; canAdd?: boolean }) {
  const open = useOpen();
  const goTo = useGoTo();
  return (
    <NoteBox>
      <FieldNote error={existingChallengeMessage(username)} />
      {challengeId && canAdd ? <TextButton label="Agregar sub-reto" onPress={() => open(`/retos/nuevo?reto=${challengeId}`)} /> : null}
      <TextButton label={challengeId ? "Ver reto" : "Ver mis retos"} onPress={() => (challengeId ? open(`/retos/${challengeId}`) : goTo("/retos"))} />
    </NoteBox>
  );
}
