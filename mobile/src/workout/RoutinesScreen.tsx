import { useSaved } from "../data/use-saved";
import { Screen } from "../ui";
import { loadRoutines } from "./data";
import { RoutineManager } from "./RoutineManager";

/** `/habitos/rutinas` */
export function RoutinesScreen() {
  const saved = useSaved(["routines"], loadRoutines);
  return (
    <Screen title="Rutinas" back saved={saved}>
      {saved.data ? <RoutineManager {...saved.data} /> : null}
    </Screen>
  );
}
