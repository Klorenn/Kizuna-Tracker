import { useState } from "react";
import { entryDateLabel } from "@/components/profile/body-view";
import type { LocalDate } from "@/domain/types";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, Input, PickerField, Sheet } from "../ui";

function WeightForm({ today, onDone }: { today: LocalDate; onDone: () => void }) {
  const save = useAction();
  const [kg, setKg] = useState("");
  const [date, setDate] = useState<string>(today);
  const submit = () => {
    if (kg.trim() === "") return;
    // today is left to the server: a sheet opened before midnight saves on the new day instead of failing
    void save.run(() => actions.cuerpo.logBodyWeight(date === today ? { kg } : { kg, date }), { success: onDone });
  };
  return (
    <>
      <Input label="Peso (kg)" keyboardType="decimal-pad" autoComplete="off" placeholder="72,4" value={kg} onChangeText={setKg} error={save.error} onSubmitEditing={submit} />
      <PickerField mode="date" label="Fecha" max={today} value={date} onChange={setDate} format={(d) => (d === today ? "Hoy" : entryDateLabel(d, today))} helper="Si ya registraste ese día, se reemplaza." />
      <Button label="Guardar peso" pending={save.pending} disabled={kg.trim() === ""} onPress={submit} />
    </>
  );
}

/** "Registrar peso": kg with comma or point, date today by default (past days allowed). */
export function BodyWeightSheet({ open, today, onClose }: { open: boolean; today: LocalDate; onClose: () => void }) {
  return (
    <Sheet open={open} title="Registrar peso" onClose={onClose}>
      {open ? <WeightForm today={today} onDone={onClose} /> : null}
    </Sheet>
  );
}
