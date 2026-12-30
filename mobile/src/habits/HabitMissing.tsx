import { EmptyState, TextButton } from "../ui";
import { useReturnTo } from "./use-return-to";

/** Deleted, archived or someone else's: the web's "página no existe". */
export function HabitMissing() {
  const returnTo = useReturnTo();
  return <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." action={<TextButton label="Volver al inicio" onPress={() => returnTo("/")} />} />;
}
