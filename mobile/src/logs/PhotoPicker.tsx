import { Image } from "expo-image";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal, PanResponder, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cropRect, frameFor, imageBox, initialCrop, panCrop, PHOTO_CROP_JPEG_QUALITY, zoomCropTo, type Crop, type Size } from "@/lib/photo-crop";
import type { UploadFile } from "../api/actions";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Sheet, Txt } from "../ui";

const NO_CAMERA = "Kizuna necesita permiso para usar la cámara.";
const NOT_OPENED = "No pudimos abrir esta foto. Prueba con otra.";
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, exif: false };

/**
 * "Add a photo": a sheet with Tomar foto and Elegir de la galería, then the framing with the fingers. Cancelling the camera,
 * the gallery or the framing comes back to the sheet. Render `ui` once and call `open()`; `onPhoto` gets the framed JPEG,
 * ready for `file(photo)`.
 */
export function usePhotoPicker({ title, aspect, round = false, outWidth, onPhoto }: {
  title: string;
  /** frame width / height; a function is read when the framing opens */
  aspect: number | (() => number);
  round?: boolean;
  outWidth: number;
  onPhoto: (jpeg: UploadFile) => void;
}): { ui: ReactNode; open: () => void } {
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ uri: string; aspect: number } | null>(null);
  const busy = useRef(false);

  async function pick(source: "camera" | "gallery") {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError(NO_CAMERA);
      const shot = await (source === "camera" ? ImagePicker.launchCameraAsync(OPTIONS) : ImagePicker.launchImageLibraryAsync(OPTIONS));
      const uri = shot.canceled ? undefined : shot.assets[0]?.uri;
      if (!uri) return;
      setChoosing(false);
      setPicked({ uri, aspect: typeof aspect === "function" ? aspect() : aspect });
    } catch {
      setError(NOT_OPENED);
    } finally {
      busy.current = false;
    }
  }

  const ui = (
    <>
      <Sheet open={choosing} title={title} onClose={() => setChoosing(false)}>
        <FieldNote error={error} />
        <Button label="Tomar foto" icon="camera" onPress={() => void pick("camera")} />
        <Button label="Elegir de la galería" icon="images" variant="secondary" onPress={() => void pick("gallery")} />
      </Sheet>
      {picked ? (
        <PhotoCropper
          uri={picked.uri}
          aspect={picked.aspect}
          round={round}
          outWidth={outWidth}
          title="Encuadra tu foto"
          confirmLabel="Guardar"
          onCancel={() => {
            setPicked(null);
            setChoosing(true);
          }}
          onDone={(jpeg) => {
            setPicked(null);
            onPhoto(jpeg);
          }}
        />
      ) : null}
    </>
  );
  return {
    ui,
    open: () => {
      setError(null);
      setChoosing(true);
    },
  };
}

/** Full-screen framing: drag to move, pinch to zoom. Gives a JPEG up to `outWidth` pixels wide; `round` only shows a circle. */
export function PhotoCropper({ uri, aspect, round = false, outWidth, title, confirmLabel = "Usar foto", onDone, onCancel }: {
  uri: string; aspect: number; round?: boolean; outWidth: number; title: string; confirmLabel?: string; onDone: (jpeg: UploadFile) => void; onCancel: () => void;
}) {
  const { colors, radius } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const [photo, setPhoto] = useState<{ uri: string; size: Size } | null>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // one pass first: upright pixels and their real size (the camera saves the turn as metadata)
  useEffect(() => {
    let gone = false;
    manipulateAsync(uri, [], { compress: 1, format: SaveFormat.JPEG }).then(
      (r) => {
        if (gone) return;
        const size = { w: r.width, h: r.height };
        setPhoto({ uri: r.uri, size });
        setCrop(initialCrop(size));
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [uri]);

  const now = useRef({ size: photo?.size, frame });
  now.current = { size: photo?.size, frame };
  const pan = useMemo(() => {
    let last: { x: number; y: number; spread: number; fingers: number } | null = null;
    const read = (e: GestureResponderEvent) => {
      const [a, b] = e.nativeEvent.touches;
      if (!a) return null;
      return b
        ? { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2, spread: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), fingers: 2 }
        : { x: a.pageX, y: a.pageY, spread: 0, fingers: 1 };
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => void (last = read(e)),
      onPanResponderMove: (e) => {
        const before = last;
        const at = read(e);
        last = at;
        const { size, frame: box } = now.current;
        // a finger that lands or lifts moves the middle point: that step does not drag
        if (!before || !at || before.fingers !== at.fingers || !size || !box) return;
        setCrop((c) => {
          if (!c) return c;
          const moved = panCrop(c, at.x - before.x, at.y - before.y, size, box);
          return before.spread > 0 && at.spread > 0 ? zoomCropTo(moved, moved.zoom * (at.spread / before.spread), size, box) : moved;
        });
      },
    });
  }, []);

  async function done() {
    if (!photo || !frame || !crop) return;
    setSaving(true);
    try {
      const { size } = photo;
      const r = cropRect(crop, size, frame);
      const originX = Math.max(0, Math.floor(r.x));
      const originY = Math.max(0, Math.floor(r.y));
      const width = Math.max(1, Math.min(size.w - originX, Math.round(r.w)));
      const height = Math.max(1, Math.min(size.h - originY, Math.round(r.h)));
      // never upscale: a small picture is saved at its own size
      const out = Math.min(outWidth, width);
      const jpeg = await manipulateAsync(photo.uri, [{ crop: { originX, originY, width, height } }, { resize: { width: out, height: Math.round(out / aspect) } }], { compress: PHOTO_CROP_JPEG_QUALITY, format: SaveFormat.JPEG });
      onDone({ uri: jpeg.uri, name: "foto.jpg", type: "image/jpeg" });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  const box = photo && frame && crop ? imageBox(crop, photo.size, frame) : null;
  const shape = { borderRadius: round ? 9999 : radius.md };
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, paddingTop: top + 16, paddingBottom: bottom + 16, backgroundColor: colors.media }}>
        <View style={{ gap: 4, paddingHorizontal: 20, paddingBottom: 8 }}>
          <Txt v="title" color="onMedia" accessibilityRole="header">{title}</Txt>
          <Txt v="small" color="onMedia">{failed ? NOT_OPENED : "Arrastra para moverla. Pellizca con dos dedos para acercar."}</Txt>
        </View>
        <View
          testID="crop-area"
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          onLayout={({ nativeEvent: { layout } }) => setFrame(frameFor(aspect, { w: layout.width - 32, h: layout.height - 32 }))}
        >
          {frame ? (
            <View {...pan.panHandlers} style={[shape, { width: frame.w, height: frame.h, overflow: "hidden" }]}>
              {photo && box ? <Image source={{ uri: photo.uri }} contentFit="fill" style={{ position: "absolute", ...box }} /> : null}
              <View pointerEvents="none" style={[shape, { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 2, borderColor: colors.onMedia }]} />
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 20, paddingTop: 12 }}>
          <Button label="Cancelar" variant="secondary" style={{ flex: 1 }} onPress={onCancel} />
          <Button label={saving ? "Guardando…" : confirmLabel} style={{ flex: 1 }} pending={saving} disabled={!box || failed} onPress={() => void done()} />
        </View>
      </View>
    </Modal>
  );
}
