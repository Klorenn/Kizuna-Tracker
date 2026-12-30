import { useState } from "react";
import { View } from "react-native";
import { HEIGHT_RANGE, parseHeightCm } from "@/domain/body";
import { useSetting } from "../offline/use-setting";
import { Button, Input, Sheet } from "../ui";

function HeightForm({ current, onDone }: { current: number | null; onDone: () => void }) {
  const action = useSetting();
  const [cm, setCm] = useState(current === null ? "" : String(current).replace(".", ","));
  const save = (value: string | null) => {
    const height = value === null ? null : parseHeightCm(value);
    if (value !== null && height === null) return action.setError(HEIGHT_RANGE);
    void action.run({ kind: "height", cm: height }, { success: onDone });
  };
  return (
    <>
      <Input label="Altura (cm)" keyboardType="decimal-pad" autoComplete="off" placeholder="172" value={cm} onChangeText={setCm} error={action.error} onSubmitEditing={() => cm.trim() !== "" && save(cm)} />
      <View style={{ gap: 8 }}>
        <Button label="Guardar altura" pending={action.pending} disabled={cm.trim() === ""} onPress={() => save(cm)} />
        {current !== null ? <Button label="Quitar altura" variant="secondary" disabled={action.pending} onPress={() => save(null)} /> : null}
      </View>
    </>
  );
}

/** "Editar altura": cm with comma or point; clearing it is allowed. */
export function BodyHeightSheet({ open, current, onClose }: { open: boolean; current: number | null; onClose: () => void }) {
  return (
    <Sheet open={open} title="Editar altura" onClose={onClose}>
      {open ? <HeightForm current={current} onDone={onClose} /> : null}
    </Sheet>
  );
}
