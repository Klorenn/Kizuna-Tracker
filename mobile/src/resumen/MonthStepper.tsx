import { View } from "react-native";
import { monthTitle, type MonthKey } from "@/domain/calendar";
import { IconButton, Txt } from "../ui";

/** Previous / next month of the detail views; null when there is no more (never past the current month). */
export function MonthStepper({ month, onPrev, onNext }: { month: MonthKey; onPrev: (() => void) | null; onNext: (() => void) | null }) {
  const title = monthTitle(month);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <IconButton icon="caret-left" label="Mes anterior" disabled={!onPrev} onPress={onPrev ?? undefined} />
      <Txt v="subtitle" center accessibilityRole="header" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {`${title.name} `}
        <Txt v="mono" color="muted" style={{ fontSize: 15 }}>{title.year}</Txt>
      </Txt>
      <IconButton icon="caret-right" label="Mes siguiente" disabled={!onNext} onPress={onNext ?? undefined} />
    </View>
  );
}
