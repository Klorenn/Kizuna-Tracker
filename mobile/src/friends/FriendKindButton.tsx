import { useState } from "react";
import { Pressable, View } from "react-native";
import { FRIEND_KIND_LABEL, FRIEND_KINDS, type FriendKind } from "@/domain/friend-kind";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, Sheet, Txt } from "../ui";
import { useSynced } from "./parts";

/** The relationship pill. */
export function KindPill({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.field }}>
      <PhosphorIcon name="users-three" size={14} color={colors.ink} />
      <Txt v="smallMedium">{label}</Txt>
    </View>
  );
}

/** Opens the list of labels for a friend; only this person sees the choice. */
export function FriendKindButton({ friendId, kind }: { friendId: string; kind: FriendKind }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useSynced(kind);
  const save = useAction();
  const close = () => setOpen(false);
  const choose = (next: FriendKind) =>
    next === current ? close() : void save.run(() => actions.usuario.setFriendKind(friendId, next), { success: () => { setCurrent(next); close(); } });
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Qué es para ti: ${FRIEND_KIND_LABEL[current]}`} onPress={() => setOpen(true)} style={{ minHeight: 44, justifyContent: "center" }}>
        <KindPill label={FRIEND_KIND_LABEL[current]} />
      </Pressable>
      <Sheet open={open} title="Qué es para ti" onClose={close}>
        <Txt v="small" color="muted">Solo tú ves esta etiqueta.</Txt>
        <View accessibilityRole="radiogroup">
          {FRIEND_KINDS.map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityLabel={FRIEND_KIND_LABEL[k]} accessibilityState={{ checked: current === k, disabled: save.pending }} disabled={save.pending} onPress={() => choose(k)} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed || save.pending ? 0.6 : 1 })}>
              <Txt style={{ flex: 1 }}>{FRIEND_KIND_LABEL[k]}</Txt>
              {current === k ? <PhosphorIcon name="check" size={18} color={colors.ink} /> : null}
            </Pressable>
          ))}
        </View>
        <FieldNote error={save.error} />
      </Sheet>
    </>
  );
}
