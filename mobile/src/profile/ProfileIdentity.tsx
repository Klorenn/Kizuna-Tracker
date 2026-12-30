import { Pressable, View } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, FieldNote, Txt } from "../ui";
import { useAvatarUpload } from "./use-avatar-upload";

/** 88 px avatar with the camera badge (44 px target), name, @usuario and join month. */
export function ProfileIdentity({ name, username, src, preset, since }: { name: string; username: string; src: string | null; preset?: number | null; since: string | null }) {
  const { colors } = useTheme();
  const { ui, pick, busy, error } = useAvatarUpload();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View>
          <Avatar name={name} size="XL" src={src} preset={preset} />
          <Pressable accessibilityRole="button" accessibilityLabel="Cambiar foto de perfil" disabled={busy} onPress={pick} style={{ position: "absolute", right: -9, bottom: -9, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, elevation: 1 }}>
              <PhosphorIcon name="camera" size={16} color={busy ? colors.muted : colors.ink} />
            </View>
          </Pressable>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="heading" accessibilityRole="header" numberOfLines={2} style={{ fontSize: 26, lineHeight: 30 }}>{name}</Txt>
          <Txt v="mono" color="muted" numberOfLines={1}>{`@${username}`}</Txt>
          {since ? <Txt v="small" color="muted">{since}</Txt> : null}
        </View>
      </View>
      {busy ? <Txt v="small" color="muted" accessibilityLiveRegion="polite">Subiendo foto…</Txt> : null}
      <FieldNote error={error} />
      {ui}
    </View>
  );
}
