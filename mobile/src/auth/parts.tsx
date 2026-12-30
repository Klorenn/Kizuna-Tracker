import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { KANJI_PATHS, KANJI_VIEWBOX } from "../brand/brand-paths.generated";
import { Seal, Wordmark } from "../brand/brand";
import { CatMark } from "../brand/CatMark";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, Screen, Txt } from "../ui";

const [, , KANJI_W, KANJI_H] = KANJI_VIEWBOX.split(" ").map(Number);

/** 絆 with a brush, barely there, behind the content. Gone on a short window (keyboard up on a small phone). */
export function KanjiWatermark({ placement = "bottom" }: { placement?: "bottom" | "middle" }) {
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  if (height <= 600) return null;
  const width = placement === "middle" ? 280 : 260;
  const at = placement === "middle" ? { right: -64, top: "50%" as const } : { right: -48, bottom: 24 };
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: "absolute", opacity: isDark ? 0.035 : 0.03, ...at }}>
      <Svg width={width} height={(width * KANJI_H) / KANJI_W} viewBox={KANJI_VIEWBOX}>{KANJI_PATHS.map((d) => <Path key={d} d={d} fill={colors.ink} />)}</Svg>
    </View>
  );
}

/** Frame of the account screens: compact brand, back, and in the sign-up its progress bar. */
export function AuthFrame({ onBack, step, total = 5, footer, children }: { onBack: () => void; step?: number; total?: number; footer?: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Screen footer={footer}>
      <KanjiWatermark />
      <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", gap: 16 }}>
        <View style={{ gap: 8 }}>
          <View accessible accessibilityLabel="Kizuna" style={{ height: 32, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <CatMark width={26} />
            <Wordmark color={colors.ink} width={78} />
            <View style={{ flex: 1 }} />
            <Seal size={22} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginLeft: -12 }}>
            <IconButton icon="caret-left" label="Atrás" onPress={onBack} />
            {step ? (
              <>
                <View accessibilityRole="progressbar" accessibilityLabel="Progreso del registro" accessibilityValue={{ min: 1, max: total, now: step, text: `Paso ${step} de ${total}` }} style={{ flex: 1, height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: colors.line }}>
                  <View style={{ height: 4, borderRadius: 2, width: `${(step / total) * 100}%`, backgroundColor: colors.accent }} />
                </View>
                <Txt v="section" color="muted">{`Paso ${step} de ${total}`}</Txt>
              </>
            ) : null}
          </View>
        </View>
        {children}
      </View>
    </Screen>
  );
}

export function StepTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="heading" accessibilityRole="header">{title}</Txt>
      {subtitle ? <Txt color="muted">{subtitle}</Txt> : null}
    </View>
  );
}

/** Line under a field: error (alert icon), ok (check) or muted. */
export function Hint({ tone, children }: { tone: "ok" | "error" | "muted"; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole={tone === "error" ? "alert" : undefined} accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 6 }}>
      {tone === "muted" ? null : <PhosphorIcon name={tone === "error" ? "warning" : "check"} size={16} color={tone === "error" ? colors.alert : colors.ink} />}
      <Txt v="small" color={tone === "muted" ? "muted" : "ink"} style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}

export const PasswordToggle = ({ shown, onToggle }: { shown: boolean; onToggle: () => void }) => (
  <IconButton icon={shown ? "eye-slash" : "eye"} color="muted" label={shown ? "Ocultar contraseña" : "Mostrar contraseña"} onPress={onToggle} />
);
