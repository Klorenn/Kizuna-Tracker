import { View } from "react-native";
import { TextButton, Txt } from "../ui";

/** One part of the screen could not be read: a line and its retry, never something that passes for "nothing yet". */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
      <Txt v="small" color="muted">No pudimos cargar esto. Inténtalo de nuevo.</Txt>
      <TextButton label="Reintentar" onPress={onRetry} />
    </View>
  );
}
