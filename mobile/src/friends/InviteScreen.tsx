import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { avatarUrl } from "@/lib/avatar";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useSaved } from "../data/use-saved";
import { Avatar, Button, Card, EmptyState, FieldNote, Screen, Txt } from "../ui";
import { loadInvite } from "./load";
import { useGoTab } from "./parts";

/** An invitation: who sent it, and "Aceptar". The web's iPhone or Android question is not needed: this is the app. */
export function InviteScreen() {
  const { code = "" } = useLocalSearchParams<{ code: string }>();
  const invite = useSaved(["invite", code], (client) => loadInvite(client, code));
  const goTab = useGoTab();
  const save = useAction();
  const accept = async () => {
    const ok = await save.run(() => actions.amigos.acceptInvite(code), {
      success: (r) => goTab(r.inviterUsername ? `/amigos?amigo=${encodeURIComponent(r.inviterUsername)}` : "/amigos"),
    });
    // it may have run out meanwhile
    if (!ok) await invite.refresh();
  };
  const who = invite.data;
  return (
    <Screen back="/amigos" saved={invite} testID="invite">
      <Card>
        {who ? (
          <View style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
            <Avatar name={who.displayName} size="L" src={avatarUrl(who.avatarPath)} preset={who.avatarPreset} />
            <View style={{ alignItems: "center", gap: 4 }}>
              <Txt v="subtitle" center>{who.displayName}</Txt>
              <Txt v="small" color="muted">{`@${who.username}`}</Txt>
            </View>
            <Txt color="muted" center>Te invitó a ser su amigo en Kizuna.</Txt>
            <FieldNote error={save.error} />
            <View style={{ alignSelf: "stretch", gap: 8 }}>
              <Button label="Aceptar invitación" pending={save.pending} onPress={() => void accept()} />
              <Button label="Ahora no" variant="ghost" onPress={() => goTab("/amigos")} />
            </View>
          </View>
        ) : (
          <EmptyState title="No pudimos usar esta invitación" body={save.error ?? "La invitación no existe o ya venció."} action={<Button small style={{ alignSelf: "center" }} label="Ir a Amigos" onPress={() => goTab("/amigos")} />} />
        )}
      </Card>
    </Screen>
  );
}
