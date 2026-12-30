import { View } from "react-native";
import { FREEZE_EXPLAINER, FREEZES_PLUS, freezesLeftCopy } from "@/domain/streak-freeze";
import { useOpen } from "../nav/open-path";
import { Card, Txt } from "../ui";

/** "Protector de racha": what is left this month and how it works. Without Plus, what Plus adds. */
export function FreezeCard({ left, allowance }: { left: number; allowance: number }) {
  const open = useOpen();
  return (
    <Card style={{ flexDirection: "row", gap: 12, padding: 16 }}>
      <Txt importantForAccessibility="no" style={{ fontSize: 22, lineHeight: 28 }}>❄️</Txt>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="bodyMedium" accessibilityRole="header" accessibilityLabel={`${freezesLeftCopy(left)} de ${allowance}`}>{freezesLeftCopy(left)}</Txt>
        <Txt v="small" color="muted">{FREEZE_EXPLAINER}</Txt>
        {allowance < FREEZES_PLUS ? (
          <Txt v="small" color="muted">
            {`Con Plus tienes ${FREEZES_PLUS} al mes · `}
            <Txt v="small" color="accent" accessibilityRole="link" onPress={() => open("/premium")} style={{ textDecorationLine: "underline" }}>Kizuna Plus</Txt>.
          </Txt>
        ) : null}
      </View>
    </Card>
  );
}
