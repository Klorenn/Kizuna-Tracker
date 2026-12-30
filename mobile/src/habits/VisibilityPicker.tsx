import { View } from "react-native";
import { VISIBILITY_HELP, VISIBILITY_LABEL } from "@/components/habit-labels";
import type { Visibility } from "@/domain/presets";
import { Segmented, Txt } from "../ui";
import { VisibilityIcon } from "./HabitIcon";

const OPTIONS = (["private", "friends", "public"] as const).map((value) => ({ value, label: VISIBILITY_LABEL[value] }));

export function VisibilityPicker({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">Visibilidad</Txt>
      <Segmented label="Visibilidad" options={OPTIONS} value={value} onChange={onChange} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <VisibilityIcon value={value} />
        <Txt v="small" color="muted" style={{ flex: 1 }}>{VISIBILITY_HELP[value]}</Txt>
      </View>
    </View>
  );
}
