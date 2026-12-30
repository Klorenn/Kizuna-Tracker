import { useWindowDimensions, View } from "react-native";
import { Seal, Wordmark } from "../brand/brand";
import { Cat } from "../components/Cat";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Screen, Txt } from "../ui";
import { LegalNote } from "./legal";
import { KanjiWatermark } from "./parts";

export function BienvenidaScreen() {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const open = useOpen();
  return (
    <Screen>
      <KanjiWatermark placement="middle" />
      <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", gap: 16, paddingTop: Math.min(96, Math.max(24, height * 0.08)) }}>
        <View style={{ alignItems: "center", gap: 12 }}>
          <Cat accent={colors.cat} size={172} />
          <View accessible accessibilityLabel="Kizuna 絆" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Wordmark color={colors.ink} width={151} />
            <Seal size={34} />
          </View>
          <Txt v="small" color="muted" center>絆, kizuna: el lazo entre amigos.</Txt>
        </View>
        <Txt v="title" accessibilityRole="header" style={{ marginTop: 8 }}>Rachas y retos con tus amigos.</Txt>
        <Txt color="muted">Marca tus hábitos, sube una foto cuando toca y lleva la cuenta de las multas entre amigos.</Txt>
      </View>
      <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", gap: 12, marginTop: "auto" }}>
        <Button label="Crear cuenta" onPress={() => open("/registro")} />
        <Button label="Ya tengo cuenta" variant="secondary" onPress={() => open("/login")} />
        <LegalNote center lead="Al continuar aceptas los" />
      </View>
    </Screen>
  );
}
