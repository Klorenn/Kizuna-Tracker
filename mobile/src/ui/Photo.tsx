import { Image } from "expo-image";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resolveAvatarSource } from "@/lib/avatar-presets";
import { env } from "../lib/env";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton } from "./Button";
import { Txt } from "./Txt";

type ZoomPhoto = { uri: string; label: string };
const ZoomContext = createContext<(p: ZoomPhoto) => void>(() => undefined);
/** Opens a photo over the whole screen: `const zoom = usePhotoZoom(); zoom({ uri, label })`. */
export const usePhotoZoom = () => useContext(ZoomContext);

export function PhotoZoomProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const [photo, setPhoto] = useState<ZoomPhoto | null>(null);
  const close = () => setPhoto(null);
  return (
    <ZoomContext.Provider value={setPhoto}>
      {children}
      <Modal visible={photo !== null} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: colors.media }}>
          <Pressable style={{ flex: 1 }} onPress={close} accessible={false}>
            {photo ? <Image source={{ uri: photo.uri }} accessibilityLabel={photo.label} contentFit="contain" style={{ flex: 1 }} /> : null}
          </Pressable>
          <View style={{ position: "absolute", top: top + 8, right: 8 }}>
            <IconButton icon="x" label="Cerrar" color="onMedia" onPress={close} />
          </View>
        </View>
      </Modal>
    </ZoomContext.Provider>
  );
}

/** A path of the web's public folder ("/avatars/preset-1.webp") as a URL the app can load. */
export const publicAsset = (path: string) => (path.startsWith("/") ? `${env().apiUrl}${path}` : path);

const SIZE = { S: 32, M: 40, L: 72, XL: 88 } as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Uploaded photo (`src`), else the cat `preset`, else initials. Tapping it opens the photo unless `zoom` is off. */
export function Avatar({ name, size = "M", src, preset, deleted = false, zoom = true }: { name: string; size?: keyof typeof SIZE; src?: string | null; preset?: number | null; deleted?: boolean; zoom?: boolean }) {
  const { colors } = useTheme();
  const open = usePhotoZoom();
  const px = SIZE[size];
  const box = { width: px, height: px, borderRadius: px / 2, borderWidth: 1, borderColor: colors.line, backgroundColor: size === "XL" ? colors.accentSoft : colors.inkSoft } as const;
  const source = resolveAvatarSource({ photo: src, preset, deleted });
  if (source.kind === "initials")
    return (
      <View importantForAccessibility="no-hide-descendants" style={[box, { alignItems: "center", justifyContent: "center" }]}>
        <Txt v={size === "S" || size === "M" ? "monoSmall" : "title"}>{initials(name)}</Txt>
      </View>
    );
  const uri = publicAsset(source.src);
  const image = <Image source={{ uri }} recyclingKey={uri} style={box} contentFit="cover" transition={0} cachePolicy="disk" />;
  if (!zoom) return image;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name === "Tú" ? "Ver tu foto" : `Ver foto de ${name}`} onPress={() => open({ uri, label: name === "Tú" ? "Tu foto" : `Foto de ${name}` })}>
      {image}
    </Pressable>
  );
}
