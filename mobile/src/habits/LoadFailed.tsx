import { View } from "react-native";
import { TextButton, Txt } from "../ui";

/** One part of a screen could not be read: a quiet line and a retry, never a zero that would pass for real. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
      <Txt v="small" color="muted">No pudimos cargar esto. Inténtalo de nuevo.</Txt>
      <TextButton label="Reintentar" onPress={onRetry} />
    </View>
  );
}
