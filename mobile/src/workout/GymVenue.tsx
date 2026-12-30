import * as Location from "expo-location";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { metersAway } from "@/components/logs/workout-view";
import { atGym, GYM_RADIUS_M, type LatLng, type Venue } from "@/domain/gym-place";
import type { PlacePick } from "@/domain/outings";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { searchPlaces } from "../map/api";
import { OutingMap } from "../map/OutingMap";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Input, ListCard, SectionHeader, Segmented, TextButton, Txt } from "../ui";

export type SavedGym = { name: string; lat: number; lng: number };

const LOCATE_MS = 12_000;

/** Where the phone is now, or null without permission, signal or an answer in time. */
async function whereAmI(): Promise<LatLng | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), LOCATE_MS); });
    const p = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), late]);
    return p && { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Casa skips the map. Gym asks for a saved place and the phone's location now, within GYM_RADIUS_M. */
export function GymVenue({ gym, venue, here, verified, onVenue, onGym, onLocated }: {
  gym: SavedGym | null;
  venue: Venue;
  here: LatLng | null;
  verified: boolean;
  onVenue: (venue: Venue) => void;
  onGym: (gym: SavedGym) => void;
  onLocated: (here: LatLng) => void;
}) {
  const { colors, radius } = useTheme();
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlacePick[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const save = useAction();

  async function search() {
    const q = query.trim();
    setNote(null);
    save.setError(null);
    setPlaces([]);
    if (q.length < 3) return setNote("Escribe al menos 3 letras del gym.");
    setSearching(true);
    try {
      const found = await searchPlaces(q);
      setPlaces(found);
      if (found.length === 0) setNote("No encontramos ese lugar. Prueba con el nombre y la comuna.");
    } catch {
      setNote("No pudimos buscar lugares. Inténtalo de nuevo.");
    } finally {
      setSearching(false);
    }
  }

  function pick({ name, lat, lng }: PlacePick) {
    setNote(null);
    void save.run(() => actions.entrenamiento.saveGymPlace({ name, lat, lng }), {
      success: () => {
        onGym({ name, lat, lng });
        setPlaces([]);
        setChanging(false);
        setQuery("");
      },
    });
  }

  async function locate() {
    setNote(null);
    setLocating(true);
    const point = await whereAmI();
    setLocating(false);
    if (point) onLocated(point);
    else setNote("Activa la ubicación para confirmar que estás en el gym.");
  }

  const near = gym && here ? atGym(here, gym) : false;
  const pins = [
    ...(gym ? [{ id: "gym", lat: gym.lat, lng: gym.lng, title: gym.name, visited: true }] : []),
    ...(here ? [{ id: "you", lat: here.lat, lng: here.lng, title: "Tú", visited: near }] : []),
  ];
  const message = save.error ?? note;

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader label="Dónde entrenaste" />
      <Segmented<Venue> label="Dónde entrenaste" value={venue} onChange={onVenue} options={[{ value: "home", label: "Casa" }, { value: "gym", label: "Gym" }]} />
      {venue === "home" ? (
        <Txt v="small" color="muted">En casa no hace falta el mapa.</Txt>
      ) : (
        <>
          {gym && !changing ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <PhosphorIcon name="map-pin" color={colors.ink} />
              <Txt numberOfLines={1} style={{ flex: 1 }}>{gym.name}</Txt>
              <TextButton label="Cambiar" onPress={() => setChanging(true)} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Input label="Busca tu gym" value={query} onChangeText={setQuery} autoComplete="off" returnKeyType="search" onSubmitEditing={() => void search()} />
              <Button label="Buscar" variant="secondary" pending={searching} disabled={save.pending} onPress={() => void search()} />
            </View>
          )}
          {places.length > 0 ? (
            <ListCard>
              {places.map((p) => (
                <Pressable key={p.placeKey} accessibilityRole="button" disabled={save.pending} onPress={() => pick(p)} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: pressed ? colors.field : "transparent" })}>
                  <Txt>{p.name}</Txt>
                  {p.detail ? <Txt v="small" color="muted">{p.detail}</Txt> : null}
                </Pressable>
              ))}
            </ListCard>
          ) : null}
          {gym ? (
            <>
              <View style={{ height: 224, overflow: "hidden", borderRadius: radius.md, borderWidth: 1, borderColor: colors.line }}>
                <OutingMap pins={pins} zones={[]} />
              </View>
              <Button label={locating ? "Buscando tu ubicación…" : "Ver si estoy en el gym"} variant="secondary" disabled={locating} onPress={() => void locate()} />
              {verified && !here ? <Txt v="small" color="muted">{`Este día ya quedó verificado en ${gym.name}.`}</Txt> : null}
              {here ? <Txt v="small">{near ? "Estás en el gym." : `Estás a ${metersAway(here, gym)}. Para marcarlo tienes que estar a menos de ${GYM_RADIUS_M} m.`}</Txt> : null}
            </>
          ) : (
            <Txt v="small" color="muted">Guarda tu gym y después confirmamos que estás ahí.</Txt>
          )}
        </>
      )}
      {message ? <Txt v="small" accessibilityRole="alert">{message}</Txt> : null}
    </View>
  );
}
