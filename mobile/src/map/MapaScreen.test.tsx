import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { OutingView } from "@/lib/outings-data";
import { createQueryClient } from "../data/query-client";
import type { MapData } from "./load";
import { MapaScreen } from "./MapaScreen";
import { ViajeScreen } from "./ViajeScreen";

const mockCall = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
const mockLoad = { mapa: jest.fn(), trips: jest.fn(), months: jest.fn(), invite: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, canGoBack: () => true, back: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "http://x" }) }));
jest.mock("../data/viewer", () => ({ useViewer: () => ({ data: { timezone: "UTC" }, savedAt: 1, failed: false, refreshing: false, refresh: async () => undefined }) }));
jest.mock("./load", () => ({
  loadMapa: () => mockLoad.mapa(), loadTrips: () => mockLoad.trips(), loadMonths: () => mockLoad.months(), loadInvite: (_c: unknown, id: string) => mockLoad.invite(id),
}));
jest.mock("./api", () => ({
  photoUrls: async () => ({}), addressAt: async () => null,
  searchPlaces: async () => [{ name: "Playa Grande", detail: "Quintay", placeKey: "coord:-33.10000:-71.70000", lat: -33.1, lng: -71.7 }],
}));
jest.mock("./OutingMap", () => ({ OutingMap: () => null }));
jest.mock("../api/actions", () => ({
  ...jest.requireActual("../api/actions"),
  actions: { mapa: new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => mockCall(fn, ...args) }) },
}));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 7)}-01`;
const outing = (over: Partial<OutingView>): OutingView => ({
  id: "o1", placeName: "Valdivia", placeDetail: "Los Ríos", placeKey: "coord:-39.80000:-73.20000", lat: -39.8, lng: -73.2, startsOn: today, endsOn: today,
  note: null, status: "planned", wentOn: null, guestName: null, companionName: null, inviteStatus: null, isOwner: true, ...over,
});
const data = (outings: OutingView[] = []): MapData => ({ month: { monthStart, completed: 0, outings }, map: { pins: [], plans: [], upcoming: [] }, friends: [{ id: "f1", name: "Ana" }] });

const qc = createQueryClient();
qc.setDefaultOptions({ queries: { ...qc.getDefaultOptions().queries, retry: false } });
const show = async (el = <MapaScreen />) => {
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={qc}>{el}</QueryClientProvider></SafeAreaProvider>);
};

beforeEach(() => {
  mockParams = {};
  mockCall.mockReset().mockResolvedValue({ ok: true, id: "new" });
  mockPush.mockReset();
  mockLoad.mapa.mockResolvedValue(data());
  mockLoad.trips.mockResolvedValue([]);
  mockLoad.months.mockResolvedValue([]);
  mockLoad.invite.mockResolvedValue(null);
});
afterEach(() => qc.clear());

it("plans an outing from the empty map: search, pick, friend, save", async () => {
  await show();
  expect(await screen.findByText("Todavía no marcas un lugar")).toBeTruthy();
  expect(screen.getByText("0 de 1")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Agregar salida" }));
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
  expect(screen.getByText("No encontramos ese lugar.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Busca un lugar"), "playa");
  await fireEvent.press(await screen.findByText("Playa Grande"));
  await fireEvent.press(screen.getByRole("button", { name: "Ana" }));
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(mockCall).toHaveBeenCalledWith("createOuting", expect.objectContaining({ place: expect.objectContaining({ name: "Playa Grande" }), startsOn: today, endsOn: today, month: monthStart, friendId: "f1" })));
});

it("marks an outing as done, and a refusal shows its reason", async () => {
  mockLoad.mapa.mockResolvedValue(data([outing({})]));
  mockCall.mockResolvedValue({ ok: false, error: "Ese mes ya cerró. Quedó vacío." });
  await show();
  await fireEvent.press(await screen.findByRole("button", { name: "Marcar Valdivia" }));
  expect(mockCall).toHaveBeenCalledWith("markOutingWent", "o1");
  expect(await screen.findByText("Ese mes ya cerró. Quedó vacío.")).toBeTruthy();
});

it("a push opens its outing, where the owner can delete it", async () => {
  mockParams = { salida: "o1" };
  mockLoad.mapa.mockResolvedValue(data([outing({ companionName: "Ana", inviteStatus: "accepted" })]));
  await show();
  expect(await screen.findByText("Dirección")).toBeTruthy();
  expect(screen.getByText("Los Ríos")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Eliminar" }));
  expect(mockCall).toHaveBeenCalledWith("cancelOuting", "o1");
  await waitFor(() => expect(screen.queryByText("Dirección")).toBeNull());
});

it("a push with a pending invitation asks for the answer", async () => {
  mockParams = { salida: "o9" };
  mockLoad.invite.mockResolvedValue({ inviteId: "i1", status: "pending", placeName: "Pucón", placeDetail: null, lat: 0, lng: 0, startsOn: today, endsOn: today, ownerName: "Ana" });
  await show();
  expect(await screen.findByText("Pucón")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Rechazar" }));
  expect(mockCall).toHaveBeenCalledWith("respondInvite", "i1", false);
});

it("a trip shows its stops and refuses a link that is not https", async () => {
  mockParams = { id: "t1" };
  mockLoad.trips.mockResolvedValue([{ id: "t1", name: "Sur", link: null, isOwner: true, stops: [{ id: "s1", placeName: "Osorno", monthStart, startsOn: today, endsOn: today, status: "went" }] }]);
  await show(<ViajeScreen />);
  const box = within(await screen.findByText("Osorno").then((n) => n.parent!));
  expect(box.getByText("Fui")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Link"), "http://x.cl");
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
  expect(screen.getByText("Ese link no es válido. Tiene que empezar con https://.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Link"), "https://x.cl/a");
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
  expect(mockCall).toHaveBeenCalledWith("setTripLink", "t1", "https://x.cl/a");
});
