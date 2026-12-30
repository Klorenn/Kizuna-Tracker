import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { entryDateLabel } from "@/components/profile/body-view";
import { formatCm, formatKg1 } from "@/domain/body";
import type { LocalDate } from "@/domain/types";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, ListRow, TextButton, Txt } from "../ui";
import { BodyEntryList, type BodyEntry } from "./BodyEntryList";
import { BodyHeightSheet } from "./BodyHeightSheet";
import { BodyWeightSheet } from "./BodyWeightSheet";

const figure = { fontSize: 24, lineHeight: 28 } as const;

/** Private "Cuerpo" card: latest weight, height and the last entries. Only ever loaded for the signed-in owner. */
export function BodyCard({ entries, height, today }: { /** newest first; null when they could not be loaded */ entries: BodyEntry[] | null; height: number | null; today: LocalDate }) {
  const { colors } = useTheme();
  const open = useOpen();
  const [sheet, setSheet] = useState<"weight" | "height" | null>(null);
  const latest = entries?.[0] ?? null;
  const close = () => setSheet(null);
  const line = (children: ReactNode, pad = 0) => <View style={{ borderTopWidth: 1, borderTopColor: colors.line, padding: pad }}>{children}</View>;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>Cuerpo</Txt>
        <PhosphorIcon name="lock-simple" size={14} color={colors.muted} />
        <Txt v="section" color="muted">Solo tú</Txt>
      </View>
      <Card>
        <View style={{ flexDirection: "row" }}>
          <View style={{ flex: 1, gap: 6, padding: 16 }}>
            <Txt v="small" color="muted">Peso</Txt>
            {latest ? (
              <>
                <Txt v="mono" style={figure}>{formatKg1(latest.kg)}</Txt>
                <Txt v="small" color="muted">{entryDateLabel(latest.date, today)}</Txt>
              </>
            ) : entries === null ? (
              <FieldNote error="No pudimos cargar tu peso. Desliza hacia abajo para reintentar." />
            ) : (
              <Txt color="muted">Aún no registras tu peso.</Txt>
            )}
          </View>
          <View style={{ flex: 1, gap: 6, padding: 16, paddingBottom: 6, borderLeftWidth: 1, borderLeftColor: colors.line }}>
            <Txt v="small" color="muted">Altura</Txt>
            <Txt v="mono" style={figure}>{height === null ? "Sin dato" : formatCm(height)}</Txt>
            <TextButton label="Editar altura" onPress={() => setSheet("height")} trailing={<PhosphorIcon name="pencil-simple" size={16} color={colors.accent} />} />
          </View>
        </View>
        {line(<Button label="Registrar peso" icon="plus" onPress={() => setSheet("weight")} />, 16)}
        {entries && entries.length > 0 ? (
          <>
            {line(<BodyEntryList entries={entries} today={today} />)}
            {line(<ListRow label={<Txt color="accent">Ver evolución</Txt>} accessibilityLabel="Ver evolución" chevron onPress={() => open("/resumen/peso")} />)}
          </>
        ) : null}
      </Card>
      <BodyWeightSheet open={sheet === "weight"} today={today} onClose={close} />
      <BodyHeightSheet open={sheet === "height"} current={height} onClose={close} />
    </View>
  );
}
