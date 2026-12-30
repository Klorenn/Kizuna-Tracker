import { View } from "react-native";
import { avatarUrl } from "@/lib/avatar";
import { Cat } from "../components/Cat";
import { useViewer } from "../data/viewer";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, Screen, Txt } from "../ui";

/** The end of the sign-up. */
export function ListoScreen() {
  const { colors } = useTheme();
  const open = useOpen();
  const me = useViewer();
  return (
    <Screen saved={me} footer={<Button label="Empezar" onPress={() => open("/", "replace")} />}>
      {me.data ? (
        <>
          <View style={{ alignItems: "center", paddingTop: 72 }}><Cat accent={colors.cat} asset="jump" size={150} /></View>
          <Avatar name={`${me.data.firstName} ${me.data.lastName}`} size="L" src={avatarUrl(me.data.avatarPath, me.data.avatarUpdatedAt)} preset={me.data.avatarPreset} />
          <View style={{ gap: 8 }}>
            <Txt v="display" accessibilityRole="header">{`Listo, @${me.data.username}`}</Txt>
            <Txt color="muted">Tu cuenta está creada. El siguiente paso es tu primer hábito.</Txt>
          </View>
        </>
      ) : null}
    </Screen>
  );
}
