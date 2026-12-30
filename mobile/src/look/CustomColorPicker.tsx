import { useState } from "react";
import { Pressable, View } from "react-native";
import { contrast, hexToHsl, hslToHex, MAX_SAVED_COLORS, parseHexColor, withSavedColor } from "@/lib/custom-color";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, IconButton, Input, Sheet, Txt } from "../ui";
import { Slider } from "./Slider";
import { setLook, useLook } from "./store";

const PLUS_ONLY = "El color personalizado está disponible con Kizuna Plus.";
const HUES = [0, 60, 120, 180, 240, 300, 360].map((h) => hslToHex({ h, s: 90, l: 50 }));

/** Any colour by hue, saturation and light, or by its code: what the browser's own colour input gives on the web. */
function PickSheet({ open, start, onClose, onDone }: { open: boolean; start: string; onClose: () => void; onDone: (hex: string) => void }) {
  const { colors, radius } = useTheme();
  const [hsl, setHsl] = useState(() => hexToHsl(start));
  const [code, setCode] = useState<string | null>(null);
  const hex = hslToHex(hsl);
  const set = (patch: Partial<typeof hsl>) => { setCode(null); setHsl((c) => ({ ...c, ...patch })); };
  return (
    <Sheet open={open} title="Elegir un color" onClose={onClose}>
      <View style={{ height: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: hex }} />
      <View>
        <Txt v="small">Tono</Txt>
        <Slider label="Tono" min={0} max={359} step={1} value={Math.round(hsl.h) % 360} track={HUES} onChange={(h) => set({ h })} />
        <Txt v="small">Saturación</Txt>
        <Slider label="Saturación" min={0} max={100} step={1} value={Math.round(hsl.s)} track={[hslToHex({ ...hsl, s: 0 }), hslToHex({ ...hsl, s: 100 })]} onChange={(s) => set({ s })} />
        <Txt v="small">Luz</Txt>
        <Slider label="Luz" min={0} max={100} step={1} value={Math.round(hsl.l)} track={["#000000", hslToHex({ ...hsl, l: 50 }), "#ffffff"]} onChange={(l) => set({ l })} />
      </View>
      <Input
        label="Código"
        mono
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={7}
        value={code ?? hex}
        onChangeText={(t) => {
          setCode(t);
          const typed = parseHexColor(t.startsWith("#") ? t : `#${t}`);
          if (typed) setHsl(hexToHsl(typed));
        }}
      />
      <Button label="Listo" onPress={() => onDone(hex)} />
    </Sheet>
  );
}

/** Plus: pick any colour, use it, and keep favourites on this phone. */
export function CustomColorPicker({ hasPlus, onError }: { hasPlus: boolean; onError: (message: string | null) => void }) {
  const { colors } = useTheme();
  const { customHex: active, savedColors: saved } = useLook();
  const [pick, setPick] = useState(active ?? saved[0] ?? "#22c55e");
  const [picking, setPicking] = useState(false);
  const plus = (run: () => void) => () => {
    onError(hasPlus ? null : PLUS_ONLY);
    if (hasPlus) run();
  };
  const use = (hex: string) => plus(() => { setPick(hex); setLook({ customHex: hex }); });
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Txt v="section" color="muted">Color personalizado</Txt>
        {hasPlus ? null : <PhosphorIcon name="lock-simple" size={13} color={colors.muted} />}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Elegir un color" onPress={plus(() => setPicking(true))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 2, borderColor: colors.line }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: pick }} />
        </Pressable>
        <Txt v="mono" color="muted" style={{ flex: 1 }}>{pick.toUpperCase()}</Txt>
        <Button small variant="secondary" icon={active === pick ? "check" : undefined} label={active === pick ? "En uso" : "Usar"} onPress={use(pick)} />
        <IconButton icon="floppy-disk" label={saved.includes(pick) ? "Color guardado" : "Guardar este color"} disabled={saved.includes(pick)} onPress={plus(() => setLook({ savedColors: withSavedColor(saved, pick) }))} />
      </View>
      {saved.length ? (
        <View accessibilityLabel="Colores guardados" style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {saved.map((hex) => (
            <View key={hex} style={{ paddingTop: 4, paddingRight: 4 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Usar el color guardado ${hex}`} accessibilityState={{ selected: active === hex }} onPress={use(hex)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 2, borderColor: active === hex ? colors.ink : "transparent" }}>
                <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: hex }}>
                  {active === hex ? <PhosphorIcon name="check" size={16} weight="bold" color={contrast(hex, "#ffffff") > 3 ? "#ffffff" : "#000000"} /> : null}
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Quitar el color guardado ${hex}`} hitSlop={8} onPress={() => { onError(null); setLook({ savedColors: saved.filter((c) => c !== hex) }); }} style={{ position: "absolute", top: 0, right: 0, width: 20, height: 20, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
                <PhosphorIcon name="x" size={10} weight="bold" color={colors.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : <Txt v="small" color="muted">{`Elige un color, toca Usar y guárdalo con el disquete. Caben ${MAX_SAVED_COLORS}.`}</Txt>}
      {picking ? <PickSheet open start={pick} onClose={() => setPicking(false)} onDone={(hex) => { setPick(hex); setPicking(false); }} /> : null}
    </View>
  );
}
