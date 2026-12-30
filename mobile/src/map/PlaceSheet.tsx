import { Image } from "expo-image";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Pressable, View } from "react-native";
import { asPlace, planMonths, type PlaceCardData } from "@/components/map/map-view";
import { monthStartOf } from "@/domain/outings";
import { PHOTO_SAVE_ERROR } from "@/lib/photo-copy";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, Sheet, TextButton, Txt, usePhotoZoom } from "../ui";
import { uploadOutingPhoto } from "./api";
import { OutingForm } from "./OutingForm";
import { AddressLine } from "./VisitedAddress";

const MAX_EDGE = 1600;

/** What a pin (or its row) opens: address, days, photo, and for its owner edit and delete. */
export function PlaceSheet({ card, onClose }: { card: PlaceCardData | null; onClose: () => void }) {
  return (
    <Sheet open={card !== null} title={card?.title ?? "Lugar"} onClose={onClose}>
      {card ? <Place key={card.id} card={card} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Place({ card, onClose }: { card: PlaceCardData; onClose: () => void }) {
  const remove = useAction();
  return (
    <>
      <AddressLine address={card.address} lat={card.lat} lng={card.lng} />
      {card.when ? <Txt v="small" color="muted">{card.when}</Txt> : null}
      {card.canPhoto ? <OutingPhoto outingId={card.id} src={card.photo} title={card.title} /> : null}
      {card.owner ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
          <OutingForm
            quiet
            title="Editar"
            month={card.memory ? monthStartOf(card.today) : monthStartOf(card.startsOn)}
            today={card.today}
            memory={card.memory}
            allowedMonths={card.memory ? undefined : planMonths(card.today, card.startsOn)}
            editing={{ id: card.id, place: asPlace(card), startsOn: card.startsOn, endsOn: card.endsOn, note: card.note ?? "", rememberedOn: card.rememberedOn }}
          />
          <TextButton label="Eliminar" color="ink" disabled={remove.pending} onPress={() => void remove.run(() => actions.mapa.cancelOuting(card.id), { success: onClose })} />
        </View>
      ) : null}
      <FieldNote error={remove.error} />
    </>
  );
}

/** Picks from the gallery and makes it a JPEG small enough for the server; null when the person cancels. */
async function pickJpeg(): Promise<string | null> {
  const shot = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false });
  const photo = shot.canceled ? null : shot.assets[0];
  if (!photo) return null;
  const resize = Math.max(photo.width, photo.height) > MAX_EDGE ? [{ resize: photo.width >= photo.height ? { width: MAX_EDGE } : { height: MAX_EDGE } }] : [];
  return (await manipulateAsync(photo.uri, resize, { compress: 0.85, format: SaveFormat.JPEG })).uri;
}

function OutingPhoto({ outingId, src, title }: { outingId: string; src: string | null; title: string }) {
  const { radius } = useTheme();
  const zoom = usePhotoZoom();
  const { run, pending, error, setError } = useAction();
  const add = async () => {
    setError(null);
    const uri = await pickJpeg().catch(() => setError(PHOTO_SAVE_ERROR));
    if (uri) await run(() => uploadOutingPhoto(outingId, uri));
  };
  return (
    <View style={{ gap: 8 }}>
      {src ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Ver la foto" onPress={() => zoom({ uri: src, label: title })} style={{ alignSelf: "flex-start" }}>
          <Image source={{ uri: src }} contentFit="cover" style={{ width: 64, height: 64, borderRadius: radius.md }} />
        </Pressable>
      ) : null}
      <TextButton label="Agregar foto" color="ink" disabled={pending} onPress={() => void add()} />
      <FieldNote error={error} />
    </View>
  );
}
