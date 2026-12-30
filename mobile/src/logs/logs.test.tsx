import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { clearReading, takeReading } from "@/lib/celebration-bus";
import { localDate } from "@/domain/dates";
import { clearHoy, readOutbox, subscribeHoy, writeOutbox, writeSnapshot } from "../hoy/store";
import type { HoySnapshot } from "../hoy/types";
import { settleOutcome } from "../offline/outcomes";
import { CardioSheet } from "./CardioSheet";
import { TiempoScreen, DistanciaScreen, VistoScreen } from "./DayLogScreens";
import { FotoScreen } from "./FotoScreen";
import { LibrosScreen } from "./LibrosScreen";
import { usePhotoPicker } from "./PhotoPicker";
import { QuantitySheet } from "./QuantitySheet";
import { ReadingSheet } from "./ReadingSheet";
import { SeriesScreen } from "./SeriesScreen";
import { Button } from "../ui";

const mockCall = jest.fn();
jest.mock("../api/actions", () => {
  const group = (g: string) => new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => mockCall(`${g}.${fn}`, ...args) });
  return { ActionError: class extends Error {}, ActionRedirect: class extends Error {}, actions: new Proxy({}, { get: (_t, g: string) => group(g) }) };
});
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock("react-native-safe-area-context", () => ({ ...jest.requireActual("react-native-safe-area-context"), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { fetch: async () => ({ isConnected: true, isInternetReachable: true }) }, addEventListener: () => () => undefined }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
// each test says how the send ends; by default the phone has no network and everything stays queued
const mockSync = jest.fn(async (_u: string) => "pending");
jest.mock("../hoy/engine", () => ({ syncHoy: (u: string) => mockSync(u) }));
const mockLoad = jest.fn();
jest.mock("./data", () => new Proxy({}, { get: (_t, name: string) => (name === "__esModule" ? false : (...args: unknown[]) => mockLoad(name, ...args)) }));
const mockTake = jest.fn();
const mockForget = jest.fn(async () => undefined);
jest.mock("../hoy/photo", () => ({ takeProofPhoto: () => mockTake(), forgetPhoto: () => mockForget() }));
jest.mock("expo-image-picker", () => ({ requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: jest.fn(), launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: "file:///g.heic" }] }) }));
const mockManipulate = jest.fn(async (..._args: unknown[]) => ({ uri: "file:///up.jpg", width: 4000, height: 3000 }));
jest.mock("expo-image-manipulator", () => ({ SaveFormat: { JPEG: "jpeg" }, manipulateAsync: (...args: unknown[]) => mockManipulate(...args) }));

let client: QueryClient;
const show = async (ui: ReactElement) => render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
const press = async (name: string) => act(async () => void fireEvent.press(screen.getByRole("button", { name })));
const type = async (label: string, value: string) => act(async () => void fireEvent.changeText(screen.getByLabelText(label), value));
const close = jest.fn();
const today = "2026-12-18";
const day = { habitId: "h1", name: "Estudiar", preset: "study", date: today, today, zone: "UTC", checkinId: "c1" };
const target = { habitId: "h1", day: today, zone: "UTC" };
const queued = () => (readOutbox("u1")?.ops ?? []).map((op) => (op.kind === "log" ? op.entry : `${op.kind}:${op.op}`));

beforeEach(() => {
  jest.clearAllMocks();
  mockCall.mockResolvedValue({ ok: true });
  mockParams = { id: "h1", fecha: today };
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clearHoy();
  clearReading();
});
afterEach(() => client.clear());

it("Tiempo: today without a check-in adds; a wrong time says why first", async () => {
  mockLoad.mockResolvedValue({ ...day, checkinId: null, entry: null });
  await show(<TiempoScreen />);
  await screen.findByText(/^Estudiar · /);
  await type("Minutos", "90");
  await press("Guardar");
  expect(screen.getByText("Los minutos van de 0 a 59. Para 90 min escribe 1 h 30 min.")).toBeTruthy();
  await press("45 min");
  await type("Qué estudiaste (opcional)", "Álgebra");
  await press("Guardar");
  expect(queued()).toEqual(["check:check", { type: "time-add", minutes: 45, topic: "Álgebra" }]);
  expect(readOutbox("u1")?.ops[1]).toMatchObject({ habitId: "h1", day: today, zone: "UTC" });
});

it("Tiempo: a stored entry is edited and deleted after a question; a past day without check-in has no form", async () => {
  mockLoad.mockResolvedValue({ ...day, entry: { minutes: 75, topic: null } });
  const view = await show(<TiempoScreen />);
  await screen.findByText("1 h 15 min");
  await press("Borrar registro");
  expect(queued()).toEqual([]);
  await press("Borrar");
  expect(queued()).toEqual([{ type: "clear", what: "time" }]);
  expect(await screen.findByText("Sin registro de tiempo")).toBeTruthy();
  await view.unmount();
  client.clear();
  mockLoad.mockResolvedValue({ ...day, date: "2026-12-01", checkinId: null, entry: null });
  await show(<TiempoScreen />);
  expect(await screen.findByText("Ese día no tiene check-in")).toBeTruthy();
});

it("reading check-in: reaching the last page finishes the book, and Hoy is told", async () => {
  await show(<ReadingSheet open onClose={close} target={target} mode={{ kind: "checkin", habitId: "h1" }} books={[{ id: "b1", title: "Dune", totalPages: 400, nextFrom: 380 }]} />);
  await type("Hasta", "401");
  await press("Guardar");
  expect(screen.getByText("El libro tiene 400 páginas.")).toBeTruthy();
  await type("Hasta", "400");
  await press("Guardar");
  expect(queued()).toEqual(["check:check", { type: "reading", input: { bookId: "b1", fromPage: 380, toPage: 400, finished: true }, title: "Dune" }]);
  expect(takeReading()).toEqual({ pages: 20, finishedTitle: "Dune" });
  expect(close).toHaveBeenCalled();
});

it("reading check-in refused: the message stays and nothing is announced", async () => {
  mockSync.mockImplementationOnce(async () => {
    for (const op of readOutbox("u1")?.ops ?? []) if (op.kind === "log") settleOutcome(op.id, "No encontramos ese hábito.");
    return "done";
  });
  await show(<ReadingSheet open onClose={close} target={target} mode={{ kind: "checkin", habitId: "h1" }} books={[{ id: "b1", title: "Dune", totalPages: null, nextFrom: 0 }]} />);
  await type("Hasta", "10");
  await press("Guardar");
  expect(screen.getByText("No encontramos ese hábito.")).toBeTruthy();
  expect(takeReading()).toBeNull();
  expect(close).not.toHaveBeenCalled();
});

it("with the app online Hoy sends in the same instant it is queued: that is not a failure, and a refusal still reaches the form", async () => {
  let answer: string | null = null;
  let sent = false;
  const stop = subscribeHoy(() => {
    if (sent) return;
    sent = true;
    const ops = readOutbox("u1")?.ops ?? [];
    writeOutbox({ userId: "u1", ops: ops.map((op) => ({ ...op, tried: true as const })) });
    for (const op of ops) if (op.kind === "log") settleOutcome(op.id, answer);
  });
  try {
    await show(<ReadingSheet open onClose={close} target={target} mode={{ kind: "edit", checkinId: "c1", entry: null }} books={[{ id: "b1", title: "Dune", totalPages: null, nextFrom: 62 }]} />);
    answer = "Revisa las páginas: la final no puede ser menor que la inicial.";
    await type("Hasta", "50");
    await press("Guardar");
    expect(screen.getByText(answer)).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    clearHoy();
    answer = null;
    sent = false;
    await type("Hasta", "90");
    await press("Guardar");
    expect(screen.queryByText(/No pudimos guardar/)).toBeNull();
    expect(close).toHaveBeenCalled();
  } finally {
    stop();
  }
});

it("outing: both field errors, then the entry in metres and seconds", async () => {
  await show(<CardioSheet open onClose={close} target={target} mode={{ kind: "add", checkinId: "c1" }} />);
  await press("Guardar");
  expect(screen.getByText("Escribe la distancia.")).toBeTruthy();
  expect(screen.getByText("Escribe el tiempo.")).toBeTruthy();
  await type("Distancia", "5,2");
  await type("Minutos", "29");
  await type("Segundos", "40");
  await press("Guardar");
  expect(queued()).toEqual([{ type: "cardio-add", input: { kind: "run", distanceM: 5200, durationS: 1780, effort: null, note: null } }]);
});

it("Distancia: deleting an outing asks first", async () => {
  mockLoad.mockResolvedValue({ ...day, tracks: true, entries: [{ id: "e1", kind: "run", distanceM: 5200, durationS: 1780, effort: 3, note: "Parque" }] });
  await show(<DistanciaScreen />);
  await screen.findByText("Esfuerzo 3 de 5 · Parque");
  await press("Borrar salida");
  await press("Borrar");
  expect(queued()).toMatchObject([{ type: "cardio-clear", entryId: "e1" }]);
  expect(await screen.findByText("Aún no hay salidas este día.")).toBeTruthy();
});

it("Visto: the next episode is suggested and saved", async () => {
  const media = [{ id: "m1", title: "Dark", kind: "series", totalSeasons: 3, totalEpisodes: 26, runtimeMin: null, hintSeason: 1, hintEpisodeTo: 3 }];
  mockLoad.mockResolvedValue({ ...day, tracks: true, entry: null, media });
  await show(<VistoScreen />);
  await screen.findByText("Dark");
  await press("Un episodio más");
  await press("Guardar");
  expect(queued()).toEqual([{ type: "watch", input: { mediaId: "m1", episodes: 2, season: 1, episodeTo: 5, minutes: null, completed: false, finished: false }, title: "Dark", mediaKind: "series" }]);
});

it("quantity: a typed amount is added in base units, and the last saved sum is undone", async () => {
  const add = jest.fn();
  const remove = jest.fn();
  await show(
    <QuantitySheet open onClose={close} config={{ unit: "ml", label: null, target: 2000, step: 250, display: "base", glassMl: 250 }} total={250} timeZone="UTC" onAdd={add} onRemove={remove}
      entries={[{ id: "e1", amount: 250, at: "2026-12-18T08:10:00Z", saved: true }, { id: "e2", amount: 100, at: "2026-12-18T09:00:00Z", saved: false }]} />,
  );
  expect(screen.getByText("08:10 · +250 ml")).toBeTruthy();
  await type("Otra cantidad (ml)", "1.250");
  await press("Sumar");
  expect(add).toHaveBeenCalledWith(1250);
  await press("Deshacer la última");
  expect(remove).toHaveBeenCalledWith("e1");
});

it("Libros: finish today, and delete with its count", async () => {
  mockLoad.mockResolvedValue({ today, books: [{ id: "b1", title: "Dune", author: "Herbert", totalPages: 400, status: "reading", finishedOn: null, currentPage: 40, readings: 1, pages: 30 }] });
  await show(<LibrosScreen />);
  await act(async () => void fireEvent.press(await screen.findByText("Dune")));
  await press("Marcar terminado");
  await press("Marcar terminado");
  expect(mockCall).toHaveBeenCalledWith("registros.setBookFinished", "b1", today);
  await act(async () => void fireEvent.press(screen.getByText("Dune")));
  await press("Borrar libro");
  expect(screen.getByText("Se borrará 1 lectura (30 páginas). Tus check-ins no cambian.")).toBeTruthy();
  await press("Borrar");
  expect(mockCall).toHaveBeenCalledWith("registros.deleteBook", "b1");
});

it("Series: a new movie from the empty list", async () => {
  mockLoad.mockResolvedValue({ today, media: [] });
  await show(<SeriesScreen />);
  await screen.findByText("Todavía no tienes títulos");
  await press("Nuevo título");
  await type("Título", "Alien");
  await act(async () => void fireEvent.press(screen.getByRole("radio", { name: "Película" })));
  await type("Duración en minutos (opcional)", "117");
  await press("Guardar");
  expect(mockCall).toHaveBeenCalledWith("visto.createMedia", { title: "Alien", kind: "movie", totalSeasons: null, totalEpisodes: null, runtimeMin: 117 });
});

describe("Foto", () => {
  const zone = "America/Santiago";
  beforeEach(() => {
    mockLoad.mockRejectedValue(new Error("offline"));
    const now = localDate(new Date(), zone);
    writeSnapshot({
      userId: "u1", savedAt: new Date().toISOString(), today: now, timeZone: zone, items: [], itemChecks: [], todayCheckins: [], checkins: [], logs: {}, quantity: {}, freezes: null,
      habits: [{ id: "h1", name: "Gym", icon: "barbell", visibility: "private", requires_photo: true, frequency_type: "daily", target_per_week: null, log_type: "workout", preset: "gym" }],
    } satisfies HoySnapshot);
  });

  it("with no network: camera, review, queued in Hoy, and Gym celebrates", async () => {
    mockTake.mockResolvedValue({ uri: "file:///p.jpg" });
    await show(<FotoScreen />);
    await screen.findByText("Revisa la foto");
    expect(readOutbox("u1")).toBeNull();
    await press("Usar esta foto");
    expect(readOutbox("u1")?.ops).toMatchObject([{ kind: "photo", habitId: "h1", uri: "file:///p.jpg", zone }]);
    expect(screen.getByText("Entrenamiento cumplido")).toBeTruthy();
    expect(screen.getByText("Racha de 1 día")).toBeTruthy();
    expect(mockForget).not.toHaveBeenCalled();
    await press("Registrar entrenamiento");
    expect(mockRouter.replace).toHaveBeenCalledWith("/habitos/h1/entrenamiento");
  });

  it("closing the camera goes back with nothing queued", async () => {
    mockTake.mockResolvedValue(null);
    await show(<FotoScreen />);
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(readOutbox("u1")).toBeNull();
  });
});

it("PhotoPicker: a gallery photo is framed and comes out as a square JPEG", async () => {
  const onPhoto = jest.fn();
  function Host() {
    const picker = usePhotoPicker({ title: "Foto de perfil", aspect: 1, round: true, outWidth: 512, onPhoto });
    return <>{picker.ui}<Button label="Abrir" onPress={picker.open} /></>;
  }
  await show(<Host />);
  await press("Abrir");
  await press("Elegir de la galería");
  await act(async () => void fireEvent(await screen.findByTestId("crop-area"), "layout", { nativeEvent: { layout: { width: 360, height: 500 } } }));
  await press("Guardar");
  expect(mockManipulate).toHaveBeenLastCalledWith("file:///up.jpg", [{ crop: { originX: 500, originY: 0, width: 3000, height: 3000 } }, { resize: { width: 512, height: 512 } }], expect.anything());
  expect(onPhoto).toHaveBeenCalledWith({ uri: "file:///up.jpg", name: "foto.jpg", type: "image/jpeg" });
});
