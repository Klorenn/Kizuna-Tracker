import { View } from "react-native";
import type { LogCard } from "@/lib/log-cards";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, Txt } from "../ui";
import { BigValue, noDash } from "./parts";

/** Tappable month cards of the REGISTROS section, two per row: each opens its detail view. */
export function LogMonthCards({ cards }: { cards: LogCard[] }) {
  const { colors } = useTheme();
  const open = useOpen();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {cards.map((c) => (
        <Card
          key={`${c.key}:${c.href}`}
          label={noDash(`${c.label} ${c.value}. ${c.caption}${c.private ? ". Solo tú" : ""}`)}
          onPress={() => open(c.href)}
          style={{ flexBasis: "45%", flexGrow: 1, maxWidth: "50%", padding: 16, gap: 4 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {c.private ? <PhosphorIcon name="lock" size={14} color={colors.muted} /> : null}
            <Txt v="small" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{c.label}</Txt>
          </View>
          <BigValue>{c.value}</BigValue>
          <Txt v="small" color="muted" numberOfLines={1}>{noDash(c.caption)}</Txt>
        </Card>
      ))}
    </View>
  );
}
