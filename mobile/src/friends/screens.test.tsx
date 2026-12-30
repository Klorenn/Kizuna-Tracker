import { onlineManager, QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { FeedEntry } from "@/lib/feed";
import { createQueryClient } from "../data/query-client";
import { AmigosScreen } from "./AmigosScreen";
import { ExplorarScreen } from "./ExplorarScreen";
import { InviteScreen } from "./InviteScreen";
import * as load from "./load";
import { NudgeButton } from "./NudgeButton";
import { PersonaScreen } from "./PersonaScreen";
import { ReactionBar } from "./ReactionBar";
import { RejectPhotoButton } from "./RejectSheet";

let mockParams: Record<string, string | undefined> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => void | (() => void)) => jest.requireActual<typeof import("react")>("react").useEffect(f, [f]),
}));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://db", supabaseAnonKey: "x", apiUrl: "https://kizuna.app" }) }));
jest.mock("./load", () => ({ loadAmigos: jest.fn(), loadActividad: jest.fn(), loadSuggestions: jest.fn(), loadPeoplePage: jest.fn(), loadPersona: jest.fn(), loadInvite: jest.fn() }));
const mockCall = jest.fn();
jest.mock("../api/actions", () => {
  const real = jest.requireActual("../api/actions");
  return { ...real, actions: new Proxy({}, { get: (_t, g: string) => new Proxy({}, { get: (_u, f: string) => (...a: unknown[]) => mockCall(`${g}.${f}`, ...a) }) }) };
});

const loaders = jest.mocked(load);
const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
let qc: QueryClient;
const show = async (ui: React.ReactElement) => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </SafeAreaProvider>,
  );
  await act(async () => void (await new Promise((r) => setTimeout(r, 0)))); // the reads answer
};
const press = (name: string | RegExp) => act(async () => void fireEvent.press(screen.getByLabelText(name)));

const card = (username: string, displayName: string) => ({ id: `id-${username}`, username, displayName, avatarSrc: null, avatarPreset: null });
const person = (n: number) => ({ ...card(`p${n}`, `Persona ${n}`), mutualCount: 0, isNew: false, relation: "none" as const });
const entry = (id: string, name: string): FeedEntry => ({
  id, cursor: { day: "2026-12-01", at: "2026-12-01T10:00:00+00:00", id }, person: { id: "ana", username: "ana", name, avatar: null }, habit: { name: "Leer", color: "salvia" }, copy: `Completó Leer ${id}`,
  localDate: "2026-12-01", time: "10:00", hasPhoto: false, photoUrl: null, streak: null, status: null, reactions: { counts: [], mine: null },
});
const amigos = { timezone: "UTC", incoming: [card("beto", "Beto")], sent: [card("caro", "Caro")], friends: [{ ...card("ana", "Ana"), status: "Racha de 3 días" }], streaksFailed: false };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  qc = createQueryClient();
  qc.setDefaultOptions({ queries: { ...qc.getDefaultOptions().queries, retry: false } });
  loaders.loadAmigos.mockResolvedValue(amigos);
  loaders.loadActividad.mockResolvedValue({ items: [entry("1", "Ana")], next: null });
  loaders.loadSuggestions.mockResolvedValue([person(1)]);
});
afterEach(() => qc.clear());

describe("Amigos", () => {
  it("shows requests, activity and friends; accepting answers that request", async () => {
    await show(<AmigosScreen />);
    expect(await screen.findByText("1 nueva")).toBeTruthy();
    expect(screen.getByText("Enviadas")).toBeTruthy();
    expect(await screen.findByText("Completó Leer 1")).toBeTruthy();
    expect(screen.getByText("· Racha de 3 días")).toBeTruthy();
    mockCall.mockResolvedValue({ ok: true });
    await press("Aceptar a Beto");
    expect(mockCall).toHaveBeenCalledWith("amigos.respondFriendRequest", "id-beto", true);
  });

  it("a push with ?solicitudes=1 reads again, says when there is nothing to answer and drops the parameter", async () => {
    mockParams = { solicitudes: "1" };
    loaders.loadAmigos.mockResolvedValue({ ...amigos, incoming: [] });
    await show(<AmigosScreen />);
    expect(await screen.findByText("No tienes solicitudes nuevas para responder.")).toBeTruthy();
    expect(mockRouter.setParams).toHaveBeenCalledWith({ q: undefined, amigo: undefined, solicitudes: undefined });
  });

  it("Ver más asks for the page after the last one and keeps the first", async () => {
    const next = { day: "2026-12-01", at: "2026-12-01T10:00:00+00:00", id: "1" };
    loaders.loadActividad.mockResolvedValueOnce({ items: [entry("1", "Ana")], next });
    await show(<AmigosScreen />);
    await screen.findByText("Completó Leer 1");
    loaders.loadActividad.mockResolvedValue({ items: [entry("2", "Ana")], next: null });
    await press("Ver más");
    expect(loaders.loadActividad).toHaveBeenLastCalledWith(expect.anything(), "me", { filter: "all", cursor: next });
    expect(screen.getByText("Completó Leer 1")).toBeTruthy();
    expect(screen.getByText("Completó Leer 2")).toBeTruthy();
    expect(screen.queryByLabelText("Ver más")).toBeNull();
  });

  it("a feed that cannot be read says so instead of 'no activity'", async () => {
    loaders.loadActividad.mockRejectedValue(new Error("x"));
    await show(<AmigosScreen />);
    expect(await screen.findByText("No pudimos cargar la actividad.")).toBeTruthy();
    expect(screen.queryByText("Todavía no hay actividad")).toBeNull();
  });

  it("Invitar shares the link", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    mockCall.mockResolvedValue({ ok: true, url: "https://kizuna.app/invite/abc" });
    await show(<AmigosScreen />);
    await screen.findByText("1 nueva");
    await press("Invitar");
    await press("Invitar con un link");
    expect(share.mock.calls[0][0]).toMatchObject({ message: "https://kizuna.app/invite/abc" });
  });
});

describe("Explorar", () => {
  it("an answered person stays in the list with the new state, and Ver más appends", async () => {
    loaders.loadPeoplePage.mockResolvedValue({ people: [person(1), person(2)], hasMore: true });
    await show(<ExplorarScreen />);
    await screen.findByText("Persona 1");
    mockCall.mockResolvedValue({ ok: true, status: "pending" });
    loaders.loadPeoplePage.mockResolvedValue({ people: [person(2), person(3)], hasMore: false });
    await press("Agregar a Persona 1");
    expect(mockCall).toHaveBeenCalledWith("amigos.sendFriendRequest", "id-p1");
    await waitFor(() => expect(qc.isFetching()).toBe(0));
    expect(screen.getByText("Solicitud enviada")).toBeTruthy();
    expect(screen.getByText("Persona 1")).toBeTruthy();
    await press("Ver más");
    expect(loaders.loadPeoplePage).toHaveBeenLastCalledWith(expect.anything(), null, 2);
    expect(screen.getAllByText(/^Persona/).map((n) => n.props.children)).toEqual(["Persona 1", "Persona 2", "Persona 3"]);
  });
  it("one letter asks for more letters and reads nothing", async () => {
    mockParams = { q: "a" };
    await show(<ExplorarScreen />);
    expect(screen.getByText("Escribe al menos 2 letras.")).toBeTruthy();
    expect(loaders.loadPeoplePage).not.toHaveBeenCalled();
  });
});

describe("/@usuario", () => {
  const profile = { username: "beto", displayName: "Beto Paz", avatarPath: null, avatarUpdatedAt: null, avatarPreset: null, habits: [] };
  it("a friend: Retar, and Eliminar amigo only after the confirmation", async () => {
    mockParams = { username: "Ana" };
    const grid = { weeks: [], monthLabels: [], total: 0, activeDays: 0 };
    const zero = { value: 0, unit: "days" as const };
    loaders.loadPersona.mockResolvedValue({
      view: "friend", timezone: "UTC", friend: { id: "ana", username: "ana", name: "Ana Ruiz", avatar: null }, kind: "amigo", ownActivity: null, nudge: "none",
      data: { streaks: { current: zero, best: zero }, record: { won: 2, lost: 1, balance: 2500 }, habits: [], activity: grid, latest: { items: [], next: null }, challenges: [], failed: [] },
    });
    await show(<PersonaScreen />);
    expect(await screen.findByText("Ana te debe $2.500")).toBeTruthy();
    expect(loaders.loadPersona).toHaveBeenCalledWith(expect.anything(), "me", "ana");
    await press("Retar");
    expect(mockRouter.push).toHaveBeenCalledWith("/retos/nuevo?amigo=ana");
    await press("Más opciones");
    await act(async () => void fireEvent.press(screen.getByText("Eliminar amigo")));
    expect(mockCall).not.toHaveBeenCalled();
    mockCall.mockResolvedValue({ ok: true });
    await press("Eliminar amigo");
    expect(mockCall).toHaveBeenCalledWith("amigos.removeFriend", "ana");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/amigos");
  });
  it("somebody who asked: the request can be answered here", async () => {
    mockParams = { username: "beto" };
    loaders.loadPersona.mockResolvedValue({ view: "public", state: "incoming", friendshipId: "f1", profile });
    await show(<PersonaScreen />);
    expect(await screen.findByText("Beto te envió una solicitud de amistad.")).toBeTruthy();
    expect(screen.queryByText("Agregar amigo")).toBeNull();
    mockCall.mockResolvedValue({ ok: true });
    await press("Rechazar a Beto");
    expect(mockCall).toHaveBeenCalledWith("amigos.respondFriendRequest", "f1", false);
  });
});

describe("invite", () => {
  it("accepts and goes to Amigos", async () => {
    mockParams = { code: "abc" };
    loaders.loadInvite.mockResolvedValue({ username: "ana", displayName: "Ana" });
    mockCall.mockResolvedValue({ ok: true, inviterUsername: "ana" });
    await show(<InviteScreen />);
    await screen.findByText("Te invitó a ser su amigo en Kizuna.");
    await press("Aceptar invitación");
    expect(mockCall).toHaveBeenCalledWith("amigos.acceptInvite", "abc");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/amigos?amigo=ana");
  });
});

describe("shared pieces", () => {
  it("a reaction moves at once and goes back when the save fails; offline nothing moves", async () => {
    let answer: (v: unknown) => void = () => undefined;
    mockCall.mockReturnValue(new Promise((r) => (answer = r)));
    await show(<ReactionBar checkinId="c1" initial={{ counts: [], mine: null }} />);
    await press(/Reaccionar con 🔥/);
    expect(screen.getByText("Reaccionaste")).toBeTruthy();
    await act(async () => answer({ ok: false, error: "Este registro ya no está disponible." }));
    expect(screen.queryByText("Reaccionaste")).toBeNull();
    expect(screen.getByText("Este registro ya no está disponible.")).toBeTruthy();
    onlineManager.setOnline(false);
    await press(/Reaccionar con 🔥/);
    onlineManager.setOnline(true);
    expect(mockCall).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Reaccionaste")).toBeNull();
  });
  it("a refused nudge switches the button to the state the server gives", async () => {
    mockCall.mockResolvedValue({ ok: false, error: "Ya le diste un empujón hoy", state: "sent" });
    await show(<NudgeButton friendId="ana" firstName="Ana" initial="available" />);
    await press("Darle un empujón");
    expect(screen.getByLabelText("Ya le diste un empujón hoy").props.accessibilityState).toMatchObject({ disabled: true });
  });
  it("rejecting a photo needs a reason", async () => {
    mockCall.mockResolvedValue({ ok: true });
    await show(<RejectPhotoButton checkinId="c1" ownerName="Ana" rejectedCount={2} />);
    await press("Rechazar foto");
    expect(screen.getByText("En este reto rechazaste 2 fotos. Ana también lo ve.")).toBeTruthy();
    await press("Foto repetida");
    await act(async () => void fireEvent.press(screen.getAllByLabelText("Rechazar foto").at(-1)!));
    expect(mockCall).toHaveBeenCalledWith("retos.rejectCheckin", "c1", "duplicate");
  });
});
