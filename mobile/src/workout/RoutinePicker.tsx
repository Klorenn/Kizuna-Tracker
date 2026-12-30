import { View } from "react-native";
import { routineCountLabel } from "@/components/logs/workout-view";
import type { Routine } from "@/domain/routines";
import { useOpen } from "../nav/open-path";
import { Sheet, TextButton, Txt } from "../ui";
import { PickRow } from "./PickRow";

/** Sheet to start an empty workout from one of the user's routines. */
export function RoutinePicker({ open, routines, exerciseCount, onClose, onPick }: { open: boolean; routines: Routine[]; exerciseCount: (r: Routine) => number; onClose: () => void; onPick: (r: Routine) => void }) {
  const go = useOpen();
  return (
    <Sheet open={open} title="Elegir rutina" onClose={onClose}>
      {routines.length === 0 ? <Txt color="muted">Aún no tienes rutinas.</Txt> : <View>{routines.map((r) => <PickRow key={r.id} name={r.name} note={routineCountLabel(exerciseCount(r))} onPress={() => onPick(r)} />)}</View>}
      <TextButton label="Administrar rutinas" onPress={() => { onClose(); go("/habitos/rutinas"); }} />
    </Sheet>
  );
}
