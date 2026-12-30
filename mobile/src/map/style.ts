import type { StyleSpecification } from "@maplibre/maplibre-react-native";
import { onlineManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createMMKV } from "react-native-mmkv";
import { frameTarget } from "@/domain/map-marks";

/** The web's map (src/components/map/OutingMap.tsx): same tiles, same night colors, same framing. */
export const LIGHT_STYLE = "https://tiles.openfreemap.org/styles/positron";
const DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";
export const PLANNED_DOT = "#8d95a8";
const NIGHT_BG = "#4a5b73";
const NIGHT: Record<string, Record<string, string>> = {
  "background-color": { background: NIGHT_BG },
  "fill-color": { water: "#163044", landuse_park: "#52647c" },
  "line-color": { "boundary_country_z0-4": "#d5dee8", "boundary_country_z5-": "#d5dee8", boundary_state: "#9aabbd" },
  "text-color": { place_country_major: "#f4f7fb", place_country_minor: "#e6edf5", place_country_other: "#d5dee8", place_state: "#c5d0dc", place_city: "#e8eef4", place_city_large: "#f4f7fb" },
};

export function nightColors(raw: StyleSpecification): StyleSpecification {
  const layers = raw.layers.map((layer) => {
    if (!layer.paint) return layer;
    const own = Object.entries(NIGHT).flatMap(([prop, byId]) => (byId[layer.id] ? [[prop, byId[layer.id]]] : []));
    return own.length ? { ...layer, paint: { ...layer.paint, ...Object.fromEntries(own) } } : layer;
  });
  return { ...raw, layers: layers as StyleSpecification["layers"] };
}

/** The night style is ours to download, so its last copy is kept: without network the map still opens with the tiles the phone has. */
const store = createMMKV({ id: "map" });
async function nightStyle(): Promise<StyleSpecification> {
  let text: string | undefined;
  try {
    const res = await fetch(DARK_STYLE);
    if (!res.ok) throw new Error("style");
    text = await res.text();
    const style = nightColors(JSON.parse(text) as StyleSpecification);
    store.set("night", text);
    return style;
  } catch (e) {
    const kept = store.getString("night");
    if (!kept) throw e;
    return nightColors(JSON.parse(kept) as StyleSpecification);
  }
}

/** No tiles: a plain background, so the pins still show. */
const plain = (dark: boolean): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": dark ? NIGHT_BG : "#f2f3f0" } }] });

/** The style to draw (null while it is being read). After `fail` it is the plain one, until `retry` or the network is back. */
export function useMapStyle(dark: boolean) {
  const [style, setStyle] = useState<string | StyleSpecification | null>(dark ? null : LIGHT_STYLE);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    setFailed(false);
    if (!dark) setStyle(LIGHT_STYLE);
    else void nightStyle().catch(() => LIGHT_STYLE).then((s) => { if (!gone) setStyle(s); });
    return () => { gone = true; };
  }, [dark, attempt]);
  const retry = () => setAttempt((n) => n + 1);
  useEffect(() => (failed ? onlineManager.subscribe((online) => { if (online) setAttempt((n) => n + 1); }) : undefined), [failed]);
  return { style: failed ? plain(dark) : style, failed, fail: () => setFailed(true), retry };
}

const PADDING = 64;
const mercator = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;

/** Center and zoom that show every pin inside `size`: Chile without pins, street level with one, never closer than the cap with several. */
export function framePins(pins: readonly { lat: number; lng: number }[], size: { width: number; height: number }): { center: [number, number]; zoom: number } {
  const target = frameTarget(pins);
  if (target.kind === "empty") return { center: [-71.4, -35.4], zoom: 3.2 };
  if (target.kind === "place") return { center: [target.lng, target.lat], zoom: target.zoom };
  const xs = pins.map((p) => p.lng);
  const ys = pins.map((p) => mercator(p.lat));
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fit = (span: number, px: number) => (span > 0 ? Math.log2(Math.max(px - 2 * PADDING, 32) / (512 * span)) : Infinity);
  const y = (north + south) / 2;
  return {
    center: [(west + east) / 2, (Math.atan(Math.exp(Math.PI * (1 - 2 * y))) * 360) / Math.PI - 90],
    zoom: Math.max(0, Math.min(target.zoomCap, fit((east - west) / 360, size.width), fit(south - north, size.height))),
  };
}
