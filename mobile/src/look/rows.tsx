import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { THEME_LABEL, THEMES, COLOR_LABEL, COLOR_NAME, COLORS, FREE_COLORS, type Color } from "@/lib/theme";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { accents } from "../theme/tokens.generated";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, Segmented, Txt } from "../ui";
import { CustomColorPicker } from "./CustomColorPicker";
import { setLook, useLook } from "./store";

/** A settings row that holds its own controls: icon, name and current value, then the controls. */
export function LookRow({ icon, label, value, children }: { icon: string; label: string; value?: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <PhosphorIcon name={icon} color={colors.ink} />
        <Txt style={{ flex: 1 }}>{label}</Txt>
        {value ? <Txt v="small" color="muted" accessibilityLiveRegion="polite">{value}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

/** "… con Kizuna Plus.", where the name opens the Plus screen. */
export function PlusLine({ before }: { before: string }) {
  const open = useOpen();
  return (
    <Txt v="small" color="muted">
      {before} <Txt v="small" color="accent" accessibilityRole="link" onPress={() => open("/premium")} style={{ textDecorationLine: "underline" }}>Kizuna Plus</Txt>.
    </Txt>
  );
}

export function ThemeRow() {
  const { theme } = useLook();
  return (
    <LookRow icon="palette" label="Tema">
      <Segmented label="Tema" options={THEMES.map((value) => ({ value, label: THEME_LABEL[value] }))} value={theme} onChange={(next) => setLook({ theme: next })} />
    </LookRow>
  );
}

/** Seventeen swatches, six per row, then the custom colour. The selected one has a check and a ring, never colour alone. */
export function ColorRow({ hasPlus }: { hasPlus: boolean }) {
  const { colors, isDark } = useTheme();
  const { color, customHex } = useLook();
  const [error, setError] = useState<string | null>(null);
  const choose = (next: Color) => {
    if (!hasPlus && !FREE_COLORS.includes(next)) return setError("Este color está disponible con Kizuna Plus.");
    setError(null);
    setLook({ color: next, customHex: null });
  };
  return (
    <LookRow icon="swatches" label="Color" value={customHex ? "Personalizado" : COLOR_LABEL[color]}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4 }}>
        {COLORS.map((c) => {
          const selected = c === color && !customHex;
          const locked = !hasPlus && !FREE_COLORS.includes(c) && !selected;
          return (
            <View key={c} style={{ width: `${100 / 6}%`, alignItems: "center" }}>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${COLOR_NAME[c]}${locked ? ", Kizuna Plus" : ""}`} onPress={() => choose(c)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 2, borderColor: selected ? colors.ink : "transparent" }}>
                <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: accents[c][isDark ? "dark" : "light"].accent }}>
                  {locked ? <PhosphorIcon name="lock-simple" size={14} color={colors.onAccent} /> : selected ? <PhosphorIcon name="check" color={colors.onAccent} /> : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
      <CustomColorPicker hasPlus={hasPlus} onError={setError} />
      {hasPlus ? null : <PlusLine before="13 colores más y tu color personalizado con" />}
      <FieldNote error={error} />
    </LookRow>
  );
}
