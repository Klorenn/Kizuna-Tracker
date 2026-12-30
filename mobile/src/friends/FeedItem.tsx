import { View } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Card, Txt } from "../ui";
import { ProofPhoto } from "./ProofPhoto";

export type FeedEntry = {
  id: string;
  who: string;
  habit: string;
  icon: string;
  when: string;
  /** Signed URL (300 s) of the proof photo, when the check-in has one and it is visible. */
  photoUrl: string | null;
  note: string | null;
};

/** Friend check-in: photo card or a compact row. */
export function FeedItem({ entry }: { entry: FeedEntry }) {
  const { colors } = useTheme();
  const title = `${entry.who} · ${entry.habit}`;
  if (entry.photoUrl)
    return (
      <ProofPhoto uri={entry.photoUrl} label={`Foto de ${entry.who}, ${entry.habit}`} height={220}>
        <Txt v="subtitle" color="onMedia">{title}</Txt>
        <Txt v="small" color="onMedia">{entry.when + (entry.note ? ` · ${entry.note}` : "")}</Txt>
      </ProofPhoto>
    );
  return (
    <Card pad style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: colors.field }}>
        <PhosphorIcon name={entry.icon} color={colors.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="bodyMedium" numberOfLines={1}>{title}</Txt>
        {entry.note ? <Txt v="small" color="muted" numberOfLines={1}>{entry.note}</Txt> : null}
      </View>
      <Txt v="small" color="muted">{entry.when}</Txt>
    </Card>
  );
}
