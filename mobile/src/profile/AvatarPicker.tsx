import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { AVATAR_PRESETS, presetUrl } from "@/lib/avatar-presets";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, publicAsset } from "../ui";

const ROW = 56;
/** the grids live inside a sheet that already scrolls, so they grow by pages instead of drawing 197 images at once */
const PAGE = 48;

/**
 * The bundled profile avatars. `row` scrolls sideways (sign-up), `grid` has 4 columns, `gridLarge` 3. The selected one
 * gets a ring and a check badge, so the state never relies on color alone.
 */
export function AvatarPicker({ value, onChange, layout = "row", label = "Elige tu avatar", disabled = false }: {
  value: number | null; onChange: (preset: number) => void; layout?: "row" | "grid" | "gridLarge"; label?: string; disabled?: boolean;
}) {
  const { colors } = useTheme();
  const start = value ?? 1;
  const [shown, setShown] = useState(() => Math.max(PAGE, Math.ceil(start / PAGE) * PAGE));
  const list = useMemo(() => AVATAR_PRESETS.slice(0, shown), [shown]);
  const tile = (n: number) => {
    const selected = n === value;
    const big = layout === "gridLarge";
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={`Avatar ${n}`}
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={() => onChange(n)}
        style={{ width: layout === "row" ? ROW + 8 : "100%", aspectRatio: 1, padding: 2, borderRadius: 999, borderWidth: 2, borderColor: selected ? colors.accent : "transparent", opacity: disabled ? 0.6 : 1 }}
      >
        <Image source={{ uri: publicAsset(presetUrl(n)) }} recyclingKey={String(n)} cachePolicy="disk" contentFit="cover" style={{ flex: 1, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.inkSoft }} />
        {selected ? (
          <View style={{ position: "absolute", right: -2, bottom: -2, width: big ? 28 : 20, height: big ? 28 : 20, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 2, borderColor: colors.paper, backgroundColor: colors.accent }}>
            <PhosphorIcon name="check" size={big ? 14 : 11} weight="bold" color={colors.onAccent} />
          </View>
        ) : null}
      </Pressable>
    );
  };
  if (layout === "row")
    return (
      <FlatList
        horizontal
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        data={AVATAR_PRESETS}
        extraData={`${value}${disabled}`}
        keyExtractor={String}
        renderItem={({ item }) => tile(item)}
        getItemLayout={(_d, index) => ({ length: ROW + 16, offset: (ROW + 16) * index, index })}
        initialScrollIndex={Math.max(0, start - 3)}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
      />
    );
  const width = layout === "grid" ? "25%" : "33.333%";
  return (
    <View style={{ gap: 12 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {list.map((n) => <View key={n} style={{ width, padding: 5 }}>{tile(n)}</View>)}
      </View>
      {shown < AVATAR_PRESETS.length ? <Button label="Ver más avatares" variant="ghost" disabled={disabled} onPress={() => setShown((s) => s + PAGE)} /> : null}
    </View>
  );
}
