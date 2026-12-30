import { Pressable } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

/** A 44 px line of a list to choose from: name and a quiet note on the right. */
export function PickRow({ name, note, disabled, onPress }: { name: string; note?: string; disabled?: boolean; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderRadius: radius.md, backgroundColor: pressed ? colors.field : "transparent" })}>
      <Txt color={disabled ? "muted" : "ink"} numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
      {note ? <Txt v="small" color="muted">{note}</Txt> : null}
    </Pressable>
  );
}
