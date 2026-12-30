import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type MapRef, type PressEventWithFeatures } from "@maplibre/maplibre-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View, type NativeSyntheticEvent } from "react-native";
import { mapPinCollection } from "@/domain/map-marks";
import { boundaryFeatureCollection, type CityZone } from "@/domain/map-zone";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, Txt } from "../ui";
import { framePins, PLANNED_DOT, useMapStyle } from "./style";
import { VisitedAddress, type VisitedPlace } from "./VisitedAddress";

type Pin = { id: string; lat: number; lng: number; title: string; visited: boolean; address?: string | null };

/** The map with its pins; it fills its parent. A tapped pin goes to `onPick`, or opens its address. */
export function OutingMap({ pins, zones, onPick }: { pins: Pin[]; zones: CityZone[]; onPick?: (id: string) => void }) {
  const { colors, radius, isDark } = useTheme();
  const { style, failed, fail, retry } = useMapStyle(isDark);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [picked, setPicked] = useState<VisitedPlace | null>(null);
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);

  const spots = pins.map((p) => `${p.lat}:${p.lng}`).join("|");
  const framed = useRef(spots);
  useEffect(() => {
    if (!size || framed.current === spots) return;
    framed.current = spots;
    camera.current?.jumpTo(framePins(pins, size));
  }, [spots, size, pins]);

  const zoomBy = async (step: number) => {
    try {
      const zoom = await map.current?.getZoom();
      if (zoom !== undefined) camera.current?.zoomTo(zoom + step, { duration: 200 });
    } catch {
      // the map is not up yet
    }
  };
  const press = (e: NativeSyntheticEvent<PressEventWithFeatures>) => {
    const pin = pins.find((p) => p.id === e.nativeEvent.features[0]?.properties?.id);
    if (!pin) return;
    if (onPick) onPick(pin.id);
    else setPicked({ title: pin.title.trim() || "Lugar", address: pin.address?.trim() || null, lat: pin.lat, lng: pin.lng });
  };

  return (
    <View testID="outing-map" style={{ flex: 1, backgroundColor: colors.field }} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {size && style ? (
        // texture: a surface view would draw over the rounded corners and lag behind the scroll
        <Map ref={map} testID="map" androidView="texture" mapStyle={style} touchRotate={false} touchPitch={false} compass={false} logo={false} onDidFailLoadingMap={fail}>
          <Camera ref={camera} initialViewState={framePins(pins, size)} />
          {zones.length > 0 ? (
            <GeoJSONSource id="zones" data={boundaryFeatureCollection(zones)}>
              <Layer id="zones-fill" type="fill" paint={{ "fill-color": colors.accent, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0, 8.5, 0.55] }} />
              <Layer id="zones-line" type="line" paint={{ "line-color": colors.accent, "line-width": 2.5, "line-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0, 8.5, 1] }} />
            </GeoJSONSource>
          ) : null}
          <GeoJSONSource id="places" testID="places" data={mapPinCollection(pins.map((p) => ({ ...p, address: p.address ?? null })))} onPress={press}>
            <Layer
              id="places-dot"
              type="circle"
              paint={{
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 4, 6, 6, 11, 9, 13, 11],
                "circle-color": ["case", ["==", ["get", "visited"], true], colors.accent, PLANNED_DOT],
                "circle-stroke-width": 1.5,
                "circle-stroke-color": "#f7f4ef",
              }}
            />
          </GeoJSONSource>
        </Map>
      ) : null}
      <View style={{ position: "absolute", top: 10, right: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <IconButton icon="plus" label="Acercar" onPress={() => void zoomBy(1)} />
        <IconButton icon="minus" label="Alejar" onPress={() => void zoomBy(-1)} />
      </View>
      {failed ? (
        <Pressable accessibilityRole="button" onPress={retry} style={{ position: "absolute", left: 12, right: 12, bottom: 12, minHeight: 44, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.surface }}>
          <Txt v="small" center>No pudimos cargar el mapa. Inténtalo de nuevo.</Txt>
        </Pressable>
      ) : null}
      <VisitedAddress place={picked} onClose={() => setPicked(null)} />
    </View>
  );
}
