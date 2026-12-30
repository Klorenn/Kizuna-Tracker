import { DAY_TYPE_LABEL, DAY_TYPES, type DayType } from "@/domain/logs";
import { Chip, ChipRow } from "../ui";

/** Multi-select of the day types, kept in the order they were tapped. */
export function DayTypeChips({ value, onChange }: { value: DayType[]; onChange: (next: DayType[]) => void }) {
  return (
    <ChipRow>
      {DAY_TYPES.map((t) => {
        const on = value.includes(t);
        return <Chip key={t} label={DAY_TYPE_LABEL[t]} selected={on} onPress={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])} />;
      })}
    </ChipRow>
  );
}
