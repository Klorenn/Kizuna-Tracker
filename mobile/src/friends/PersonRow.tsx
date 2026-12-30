import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { metaLine } from "@/components/person-meta";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Txt } from "../ui";

export { metaLine };

export type PersonRowData = {
  username: string;
  displayName: string;
  avatarSrc: string | null;
  avatarPreset: number | null;
  mutualCount?: number;
  isNew?: boolean;
};

/** Avatar (opens the photo) and name + @usuario (opens the profile). `hint` follows the handle, `meta` is a third line. */
export function PersonLink({ person, hint, meta, chevron = false }: { person: PersonRowData; hint?: string; /** a string (even empty) keeps the line's height */ meta?: string; chevron?: boolean }) {
  const { colors } = useTheme();
  const open = useOpen();
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar name={person.displayName} src={person.avatarSrc} preset={person.avatarPreset} />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[person.displayName, `@${person.username}`, hint, meta].filter(Boolean).join(", ")}
        onPress={() => open(`/@${person.username}`)}
        style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyMedium" numberOfLines={1}>{person.displayName}</Txt>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Txt v="mono" color="muted" numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, lineHeight: 19 }}>{`@${person.username}`}</Txt>
            {hint ? <Txt v="small" color="muted">{`· ${hint}`}</Txt> : null}
          </View>
          {meta === undefined ? null : <Txt v="small" color="muted" numberOfLines={1} style={{ minHeight: 19 }}>{meta}</Txt>}
        </View>
        {chevron ? <PhosphorIcon name="caret-right" size={18} color={colors.muted} /> : null}
      </Pressable>
    </View>
  );
}

/**
 * A person in a list: avatar, name, @usuario, one meta line and one action slot beside the link. The meta line is always
 * reserved (`showMeta`), so a row keeps its height whether it has something to say or not.
 */
export function PersonRow({ person, action, notice = null, showMeta = true }: {
  person: PersonRowData;
  action: ReactNode;
  /** a message under the row (an error), full width so it never squeezes the action slot */
  notice?: ReactNode;
  showMeta?: boolean;
}) {
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <PersonLink person={person} meta={showMeta ? (metaLine(person) ?? "") : undefined} />
        <View style={{ width: 116, alignItems: "flex-end" }}>{action}</View>
      </View>
      {notice}
    </View>
  );
}
