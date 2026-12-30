import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { AppState, View } from "react-native";
import { activeAnnouncement, announcementDismissKey } from "@/lib/app-settings";
import { useAppSettings } from "../data/app-settings";
import { useFlag } from "../data/device-flags";
import { useIsAdmin } from "../data/me";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, Txt } from "../ui";

/** Hidden until dismissed on this phone; a new text shows again. */
function Announcement({ text, tone }: { text: string; tone: "info" | "warning" }) {
  const { colors, radius } = useTheme();
  const [dismissed, dismiss] = useFlag(announcementDismissKey(text));
  if (dismissed) return null;
  const warning = tone === "warning";
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 8, paddingLeft: 14, borderRadius: radius.md, borderWidth: 1, borderColor: warning ? colors.alert : colors.accent, backgroundColor: warning ? colors.alertSoft : colors.accentSoft }}>
      <PhosphorIcon name={warning ? "warning" : "info"} weight="fill" color={warning ? colors.alertText : colors.accent} />
      <Txt style={{ flex: 1, paddingVertical: 10 }}>{text}</Txt>
      <IconButton icon="x" label="Cerrar aviso" color="muted" size={18} onPress={dismiss} />
    </View>
  );
}

/** The owner's announcement above the screens; maintenance replaces them for everyone but admins. */
export function AppNotices({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const settings = useAppSettings();
  const admin = useIsAdmin();
  useEffect(() => {
    // someone waiting on the maintenance screen gets back in when it ends
    const again = () => void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === "app-settings" });
    const app = AppState.addEventListener("change", (s) => s === "active" && again());
    const tick = settings?.maintenance ? setInterval(again, 60_000) : null;
    return () => {
      app.remove();
      if (tick) clearInterval(tick);
    };
  }, [client, settings?.maintenance]);
  if (settings?.maintenance && !admin)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24, backgroundColor: colors.bg }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft }}>
          <PhosphorIcon name="wrench" weight="fill" size={30} color={colors.accent} />
        </View>
        <Txt v="heading" center accessibilityRole="header">Estamos haciendo mantenimiento</Txt>
        <Txt color="muted" center>{settings.maintenanceMessage ?? "Kizuna vuelve en un rato. Tus hábitos y rachas están a salvo."}</Txt>
      </View>
    );
  const news = settings ? activeAnnouncement(settings) : null;
  return (
    <View style={{ flex: 1 }}>
      {settings?.maintenance ? <Txt v="smallMedium" color="alertText" center>Mantenimiento activo</Txt> : null}
      {news ? <Announcement text={news.text} tone={news.tone} /> : null}
      {children}
    </View>
  );
}
