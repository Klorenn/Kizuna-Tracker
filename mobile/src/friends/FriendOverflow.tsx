import { useState } from "react";
import { Pressable, View } from "react-native";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, ListCard, ListRow, Sheet, Txt } from "../ui";
import { useGoTab } from "./parts";

/** "Más opciones" of a friend: "Eliminar amigo", which first says what happens to challenges, activity and debts. */
export function FriendOverflow({ userId, firstName }: { userId: string; firstName: string }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const goTab = useGoTab();
  const save = useAction();
  const close = () => {
    if (save.pending) return;
    setOpen(false);
    setConfirming(false);
    save.setError(null);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Más opciones" onPress={() => setOpen(true)} style={({ pressed }) => ({ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1, borderColor: colors.outlineStrong, backgroundColor: pressed ? colors.field : colors.surface })}>
        <PhosphorIcon name="dots-three" size={22} color={colors.ink} />
      </Pressable>
      <Sheet open={open} title={confirming ? `Eliminar a ${firstName}` : firstName} onClose={close}>
        {confirming ? (
          <>
            <Txt>Se cancelan los retos activos y propuestos entre ustedes.</Txt>
            <Txt>Dejan de ver los hábitos, la actividad y las fotos del otro.</Txt>
            <Txt color="muted">Las deudas que ya tienen se mantienen en Deudas.</Txt>
            <FieldNote error={save.error} />
            <View style={{ gap: 8 }}>
              <Button variant="danger" icon="user-minus" label={save.pending ? "Eliminando…" : "Eliminar amigo"} pending={save.pending} style={{ borderColor: colors.alert }} onPress={() => void save.run(() => actions.amigos.removeFriend(userId), { success: () => { setOpen(false); goTab("/amigos"); } })} />
              <Button variant="ghost" label="Cancelar" disabled={save.pending} onPress={close} />
            </View>
          </>
        ) : (
          <ListCard>
            <ListRow icon="user-minus" label="Eliminar amigo" hint="Te pediremos confirmación" tone="danger" onPress={() => setConfirming(true)} />
          </ListCard>
        )}
      </Sheet>
    </>
  );
}
