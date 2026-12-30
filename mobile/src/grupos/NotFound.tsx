import { useOpen } from "../nav/open-path";
import { Button, EmptyState, Screen } from "../ui";

/** The web's 404: not a group, or not one this person can see. */
export function NotFound({ back }: { back: string }) {
  const open = useOpen();
  return (
    <Screen back={back}>
      <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." action={<Button label="Volver al inicio" small style={{ alignSelf: "center" }} onPress={() => open("/", "replace")} />} />
    </Screen>
  );
}
