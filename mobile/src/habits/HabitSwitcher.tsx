import { View } from "react-native";
import type { HabitColor } from "@/domain/habit-colors";
import { useTheme } from "../theme/ThemeProvider";
import { Chip, ChipRow } from "../ui";
import { SelectField } from "./pickers";

/** Which habit Resumen shows. With two or more it starts with `allValue` (every habit at once). */
export function HabitSwitcher({ habits, value, allValue, onChange }: { habits: { id: string; name: string; color: HabitColor }[]; value: string; allValue: string; onChange: (id: string) => void }) {
  const { habitColor } = useTheme();
  if (habits.length > 2)
    return <SelectField label="Hábito" hideLabel value={value} onChange={onChange} options={[{ value: allValue, label: "Todos los hábitos" }, ...habits.map((h) => ({ value: h.id, label: h.name }))]} />;
  return (
    <ChipRow scroll>
      {habits.length > 1 ? <Chip label="Todos" selected={value === allValue} onPress={() => onChange(allValue)} /> : null}
      {habits.map((h) => (
        <Chip key={h.id} label={h.name} selected={value === h.id} onPress={() => onChange(h.id)} icon={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: habitColor(h.color) }} />} />
      ))}
    </ChipRow>
  );
}
