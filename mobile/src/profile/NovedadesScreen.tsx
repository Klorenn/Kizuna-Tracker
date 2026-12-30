import { View } from "react-native";
import { CHANGE_TYPE_LABEL, RELEASE_KIND_LABEL, releaseDateLabel, RELEASES, type ChangeType } from "@/lib/releases";
import type { ThemeColors } from "../theme/theme";
import { useTheme } from "../theme/ThemeProvider";
import { Card, Screen, Txt } from "../ui";

type Tone = readonly [background: keyof ThemeColors, text: keyof ThemeColors];
const ACCENT: Tone = ["accentSoft", "accent"];
const QUIET: Tone = ["field", "muted"];
const CHANGE: Record<ChangeType, Tone> = { new: ACCENT, improved: ["field", "ink"], fixed: QUIET };

function Tag({ label, tone: [background, text], width }: { label: string; tone: Tone; width?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ minHeight: 20, minWidth: width, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors[background] }}>
      <Txt v="label" color={text}>{label}</Txt>
    </View>
  );
}

/** What changed in each version, newest first. The team-only notes stay in the admin panel. */
export function NovedadesScreen() {
  return (
    <Screen title="Novedades" back="/perfil/ajustes">
      <Txt color="muted">Lo que cambió en cada versión de Kizuna.</Txt>
      <View style={{ gap: 16 }}>
        {RELEASES.map((r, i) => (
          <Card key={r.version} style={{ padding: 16 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 }}>
              <Txt v="mono">{`v${r.version}`}</Txt>
              <Tag label={RELEASE_KIND_LABEL[r.kind]} tone={r.kind === "version" ? ACCENT : QUIET} />
              {i === 0 ? <Tag label="Actual" tone={["accent", "onAccent"]} /> : null}
              <Txt v="small" color="muted" style={{ marginLeft: "auto" }}>{releaseDateLabel(r.date)}</Txt>
            </View>
            <Txt v="subtitle" accessibilityRole="header" style={{ marginTop: 8 }}>{r.title}</Txt>
            <View style={{ marginTop: 12, gap: 10 }}>
              {r.changes.map((c) => (
                <View key={c.text} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <Tag label={CHANGE_TYPE_LABEL[c.type]} tone={CHANGE[c.type]} width={66} />
                  <Txt style={{ flex: 1 }}>{c.text}</Txt>
                </View>
              ))}
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
