import { View } from "react-native";
import { Txt } from "../ui";
import { useTint } from "./tint";

/** The small chip of a row whose habit is linked to a group. One line, truncated; reads "Grupo <nombre>". */
export function GroupChip({ name, color }: { name: string; color: string }) {
  const tint = useTint(color);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Grupo ${name}`} style={{ height: 20, maxWidth: 160, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, borderRadius: 10, backgroundColor: tint.soft }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tint.solid }} />
      <Txt v="smallMedium" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
    </View>
  );
}
