import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { onlineManager } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OutingMap } from "./OutingMap";
import { framePins, LIGHT_STYLE, nightColors } from "./style";

jest.mock("@maplibre/maplibre-react-native", () => {
  const { View } = jest.requireActual("react-native");
  return { Map: View, Camera: () => null, GeoJSONSource: View, Layer: () => null };
});
jest.mock("./api", () => ({ addressAt: async () => "Calle Larga 1" }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "http://x" }) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const PIN = { id: "p1", lat: -39.8, lng: -73.2, title: "Valdivia", visited: true };
const show = async (onPick?: (id: string) => void) => {
  await render(<SafeAreaProvider initialMetrics={metrics}><OutingMap pins={[PIN]} zones={[]} onPick={onPick} /></SafeAreaProvider>);
  await fireEvent(screen.getByTestId("outing-map"), "layout", { nativeEvent: { layout: { width: 320, height: 420 } } });
};
const NOTICE = "No pudimos cargar el mapa. Inténtalo de nuevo.";
const tap = () => fireEvent(screen.getByTestId("places"), "press", { nativeEvent: { features: [{ properties: { id: "p1" } }] } });

describe("OutingMap", () => {
  it("a tapped pin goes to onPick, or shows its address", async () => {
    const onPick = jest.fn();
    await show(onPick);
    await tap();
    expect(onPick).toHaveBeenCalledWith("p1");
    await screen.unmount();
    await show();
    await tap();
    expect(await screen.findByText("Calle Larga 1")).toBeTruthy();
  });

  it("without tiles it keeps the pins on a plain map and says so, and tries again when the network is back", async () => {
    await show();
    expect(screen.getByTestId("map").props.mapStyle).toBe(LIGHT_STYLE);
    await fireEvent(screen.getByTestId("map"), "didFailLoadingMap");
    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(screen.getByTestId("map").props.mapStyle.layers).toHaveLength(1);
    expect(screen.getByTestId("places").props.data.features).toHaveLength(1);
    await act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(screen.getByTestId("map").props.mapStyle).toBe(LIGHT_STYLE);
  });
});

describe("map style", () => {
  it("frames none, one and several pins as the web", () => {
    const size = { width: 320, height: 420 };
    expect(framePins([], size)).toEqual({ center: [-71.4, -35.4], zoom: 3.2 });
    expect(framePins([PIN], size)).toEqual({ center: [-73.2, -39.8], zoom: 13 });
    expect(framePins([PIN, { lat: -39.81, lng: -73.21 }], size).zoom).toBe(10);
    const far = framePins([PIN, { lat: -18.5, lng: -70.3 }], size);
    expect(far.center[0]).toBeCloseTo(-71.75);
    expect(far.center[1]).toBeLessThan(-29.15);
    // 292 px of 512 * 2^z cover the height between both pins
    expect(far.zoom).toBeCloseTo(3.1, 0);
  });
  it("repaints only the night layers", () => {
    const water = { id: "water", type: "fill", source: "s", "source-layer": "w", paint: { "fill-color": "#000", "fill-opacity": 1 } } as const;
    const road = { id: "road", type: "line", source: "s", "source-layer": "r", paint: { "line-color": "#111" } } as const;
    const out = nightColors({ version: 8, sources: {}, layers: [water, road] });
    expect(out.layers).toEqual([{ ...water, paint: { "fill-color": "#163044", "fill-opacity": 1 } }, road]);
  });
});
