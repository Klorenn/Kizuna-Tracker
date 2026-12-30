import { Pressable, View } from "react-native";
import { useSaved, type Client } from "../data/use-saved";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";

export async function loadUnread(client: Client): Promise<number> {
  const { count, error } = await client.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Circular bell with an unread dot. */
export function NotificationBell() {
  const { colors } = useTheme();
  const open = useOpen();
  const unread = useSaved(["unread"], loadUnread).data ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
      onPress={() => open("/notificaciones")}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.accent, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.accentSoft : "transparent" })}
    >
      <PhosphorIcon name="bell" color={colors.ink} />
      {unread > 0 ? <View style={{ position: "absolute", top: -2, right: -2, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.paper, backgroundColor: colors.accent }} /> : null}
    </Pressable>
  );
}
