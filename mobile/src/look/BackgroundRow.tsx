import { useState } from "react";
import { Dimensions, Pressable, useWindowDimensions, View } from "react-native";
import {
  BACKGROUND_GROUPS, BACKGROUND_LABEL, BACKGROUND_LEVELS, BACKGROUND_NAME, BACKGROUND_PHOTO_HINT, BACKGROUNDS, FREE_BACKGROUND_LEVEL, FREE_BACKGROUNDS, isFreeBackground, SURFACE_LABEL, SURFACE_LEVELS,
  type Background, type BackgroundLevel, type SurfaceLevel,
} from "@/lib/background";
import { PhosphorIcon } from "../icons/svg";
import { usePhotoPicker } from "../logs/PhotoPicker";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Chip, ChipRow, FieldNote, Segmented, Sheet, Txt } from "../ui";
import { BackgroundArt } from "./Backdrop";
import { saveBackgroundPhoto } from "./photo";
import { LookRow, PlusLine } from "./rows";
import { Slider } from "./Slider";
import { setLook, useLook } from "./store";

const PLUS_ONLY = "Este fondo está disponible con Kizuna Plus.";
const PLUS_COUNT = BACKGROUNDS.length - FREE_BACKGROUNDS.length - 1;

/** The background, how much of it shows and how see-through cards are. One category at a time, in its own sheet. */
export function BackgroundRow({ hasPlus }: { hasPlus: boolean }) {
  const { colors, radius } = useTheme();
  const { background: bg, strength, surface } = useLook();
  const { width } = useWindowDimensions();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [tab, setTab] = useState<"presets" | "upload">(bg === "foto" ? "upload" : "presets");
  const [label, setLabel] = useState<string | null>(null);
  const group = BACKGROUND_GROUPS.find((g) => g.label === label) ?? BACKGROUND_GROUPS.find((g) => g.items.includes(bg)) ?? BACKGROUND_GROUPS[0];
  const lock = hasPlus ? null : <PhosphorIcon name="lock-simple" size={14} color={colors.muted} />;

  // framed to this screen's own shape: what is framed is what shows
  const picker = usePhotoPicker({
    title: "Tu foto de fondo",
    aspect: () => Dimensions.get("window").width / Dimensions.get("window").height,
    outWidth: 1080,
    onPhoto: async ({ uri }) => {
      setBusy(true);
      setError(null);
      await saveBackgroundPhoto(uri).catch(() => setError("No pudimos usar esa foto. Prueba con otra."));
      setBusy(false);
    },
  });
  const choose = (next: Background) => {
    if (!hasPlus && !isFreeBackground(next)) return setError(PLUS_ONLY);
    setError(null);
    if (next !== "foto") return setLook({ background: next });
    setGallery(false);
    picker.open();
  };
  const chooseStrength = (next: number) => {
    if (!hasPlus && next > FREE_BACKGROUND_LEVEL) return setError("La intensidad máxima está disponible con Kizuna Plus.");
    setError(null);
    setLook({ strength: next as BackgroundLevel });
  };
  const chooseSurface = (next: number) => {
    if (!hasPlus && next > 0) return setError("Los botones translúcidos están disponibles con Kizuna Plus.");
    setError(null);
    setLook({ surface: next as SurfaceLevel });
  };
  const tile = Math.floor((width - 40 - 16) / 3);

  return (
    <LookRow icon="image-square" label="Fondo" value={busy ? "Preparando la foto…" : BACKGROUND_LABEL[bg]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View importantForAccessibility="no-hide-descendants" style={{ width: 80, height: 56, overflow: "hidden", borderRadius: radius.md, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.paper }}>
          <BackgroundArt bg={bg} width={76} height={52} preview />
        </View>
        <Button label="Cambiar fondo" variant="secondary" disabled={busy} style={{ flex: 1 }} onPress={() => setGallery(true)} />
      </View>
      {bg === "foto" ? <Txt v="small" color="muted">Tu foto se guarda solo en este teléfono.</Txt> : null}
      {hasPlus ? null : <PlusLine before={`${PLUS_COUNT} fondos más (abstractos, minimalistas, motivos y grabados japoneses), tu propia foto, la intensidad máxima y la transparencia de botones y tarjetas con`} />}
      {gallery ? null : <FieldNote error={error} />}
      {picker.ui}
      <Sheet open={gallery} title="Elige un fondo" onClose={() => setGallery(false)} footer={<><FieldNote error={error} /><Button label="Listo" onPress={() => setGallery(false)} /></>}>
        <Segmented label="Tipo de fondo" options={[{ value: "presets", label: "Predeterminados" }, { value: "upload", label: "Subir" }]} value={tab} onChange={setTab} />
        {tab === "upload" ? (
          <View style={{ gap: 8 }}>
            <Button variant="secondary" icon={bg === "foto" ? "check" : hasPlus ? "image-square" : "lock-simple"} label={bg === "foto" ? "Cambiar tu foto" : "Subir tu foto"} accessibilityLabel={bg === "foto" ? "Cambiar tu foto de fondo" : `Subir tu foto${hasPlus ? "" : ", Kizuna Plus"}`} disabled={busy} onPress={() => choose("foto")} />
            <Txt v="small" color="muted">{BACKGROUND_PHOTO_HINT}</Txt>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <ChipRow scroll>{BACKGROUND_GROUPS.map((g) => <Chip key={g.label} label={g.label} selected={g.label === group.label} onPress={() => setLabel(g.label)} />)}</ChipRow>
            <View accessibilityRole="radiogroup" accessibilityLabel={`Fondo: ${group.label}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {group.items.map((b) => {
                const selected = b === bg;
                const locked = !hasPlus && !isFreeBackground(b) && !selected;
                return (
                  <Pressable key={b} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${BACKGROUND_NAME[b]}${locked ? ", Kizuna Plus" : ""}`} onPress={() => choose(b)} style={{ width: tile, alignItems: "center", gap: 4 }}>
                    <View style={{ width: tile, height: 80, overflow: "hidden", borderRadius: radius.md, borderWidth: 2, borderColor: selected ? colors.ink : colors.line, backgroundColor: colors.paper }}>
                      <BackgroundArt bg={b} width={tile - 4} height={76} preview />
                      {locked || selected ? (
                        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" }}>
                          <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.surface }}>
                            <PhosphorIcon name={locked ? "lock-simple" : "check"} size={locked ? 14 : 16} weight={locked ? "light" : "bold"} color={colors.ink} />
                          </View>
                        </View>
                      ) : null}
                    </View>
                    <Txt v="small" color="muted" numberOfLines={1}>{BACKGROUND_LABEL[b]}</Txt>
                  </Pressable>
                );
              })}
            </View>
            {group.credit ? <Txt v="small" color="muted">{group.credit}</Txt> : null}
          </View>
        )}
        <View style={{ gap: 4 }}>
          <Txt v="section" color="muted">Cuánto se ve el fondo</Txt>
          <Slider label="Cuánto se ve el fondo" value={strength} min={BACKGROUND_LEVELS[0]} max={100} step={10} shown={`${strength}%`} onChange={chooseStrength} />
          {hasPlus ? null : <Txt v="small" color="muted">{`Hasta ${FREE_BACKGROUND_LEVEL}% es gratis; más arriba, con Kizuna Plus.`}</Txt>}
        </View>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Txt v="section" color="muted">Transparencia de botones y tarjetas</Txt>
            {lock}
          </View>
          <Slider label="Transparencia de botones y tarjetas" value={surface} min={0} max={SURFACE_LEVELS[SURFACE_LEVELS.length - 1]} step={20} shown={surface === 0 ? SURFACE_LABEL[0] : `${SURFACE_LABEL[surface]} · ${surface}%`} onChange={chooseSurface} />
          <Txt v="small" color="muted">Cuanto más alto, más se ve el fondo a través de tarjetas y botones.</Txt>
        </View>
      </Sheet>
    </LookRow>
  );
}
