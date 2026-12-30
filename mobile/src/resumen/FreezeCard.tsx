import { View } from "react-native";
import { FREEZE_EXPLAINER, FREEZES_PLUS, freezesLeftCopy } from "@/domain/streak-freeze";
import { useOpen } from "../nav/open-path";
import { Card, TextButton, Txt } from "../ui";

/** "Protector de racha": what is left this local month and how it works; without Plus, the way to it. */
export function FreezeCard({ left, allowance, plus }: { left: number; allowance: number; plus: boolean }) {
  const open = useOpen();
  return (
    <Card style={{ flexDirection: "row", gap: 12, padding: 16 }}>
      <Txt importantForAccessibility="no" style={{ fontSize: 22, lineHeight: 28 }}>❄️</Txt>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="bodyMedium" accessibilityRole="header" accessibilityLabel={`${freezesLeftCopy(left)} de ${allowance}`}>{freezesLeftCopy(left)}</Txt>
        <Txt v="small" color="muted">{FREEZE_EXPLAINER}</Txt>
        {!plus ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
            <Txt v="small" color="muted">{`Con Plus tienes ${FREEZES_PLUS} al mes · `}</Txt>
            <TextButton label="Kizuna Plus" onPress={() => open("/premium")} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}
