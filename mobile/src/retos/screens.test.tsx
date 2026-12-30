import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { ChallengeCardData } from "@/components/challenge-card-data";
import { activityGrid } from "@/lib/profile-view";
import { createQueryClient } from "../data/query-client";
import { DeudasScreen } from "./DeudasScreen";
import { EditarRetoScreen } from "./EditarRetoScreen";
import * as load from "./load";
import { NuevoRetoScreen } from "./NuevoRetoScreen";
import { PracticaScreen } from "./PracticeForm";
import { RetoScreen } from "./RetoScreen";
import { RetosScreen } from "./RetosScreen";

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams, useFocusEffect: () => undefined }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://x", supabaseAnonKey: "k", apiUrl: "http://x" }) }));
jest.mock("./load");
const mockCall = jest.fn();
jest.mock("../api/actions", () => ({
  ...jest.requireActual("../api/actions"),
  actions: new Proxy({}, { get: (_t, g: string) => new Proxy({}, { get: (_u, f: string) => (...args: unknown[]) => mockCall(`${g}.${f}`, ...args) }) }),
}));

const loaders = load as jest.Mocked<typeof load>;
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
let client = createQueryClient();
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{ui}</QueryClientProvider></SafeAreaProvider>);
const press = async (label: string, at = 0) => act(async () => void fireEvent.press((await screen.findAllByLabelText(label))[at]));

beforeEach(() => {
  jest.clearAllMocks();
  client = createQueryClient();
  mockParams = {};
  mockCall.mockResolvedValue({ ok: true });
});
afterEach(() => client.clear());

const incoming: ChallengeCardData = {
  id: id(1), kind: "incoming", otherName: "Beto", habitName: "Correr", summary: "3 por semana · 4 semanas", fine: 2500, requiresPhoto: false, weeksLabel: "4 semanas",
  habits: [{ id: id(5), name: "Leer", requiresPhoto: false }],
  items: [{
    id: id(2), position: 1, status: "proposed", myHabit: "", theirHabit: "Correr", target: 3, requiresPhoto: false, startsOn: null, pendingFor: "me", progress: null,
    create: { habitIcon: "target", habitKind: "Solo marcar", createSubline: "Hábito nuevo · 3 por semana", createSimple: false, sourceReadable: true },
  }],
};

it("a proposal is accepted creating the habit, or with one of mine", async () => {
  loaders.retos.mockResolvedValue({ active: [], proposed: [incoming], done: [], practice: null });
  await show(<RetosScreen />);
  await screen.findByText(/Beto te propone un reto/);
  await press("Aceptar");
  await press("Aceptar reto");
  expect(mockCall).toHaveBeenLastCalledWith("retos.acceptChallengeWithHabits", id(1), { [id(2)]: "create" });
  await press("Aceptar");
  await press("Leer");
  await press("Aceptar reto");
  expect(mockCall).toHaveBeenLastCalledWith("retos.acceptChallengeWithHabits", id(1), { [id(2)]: { habitId: id(5) } });
});

const nuevo = { friends: [{ id: id(3), name: "Beto Prueba", username: "beto" }], habits: [{ id: id(4), name: "Leer", icon: "book", requiresPhoto: false, visibility: "friends" }], openTerms: {} };

it("a new challenge is sent with its terms; one that already exists shows the way into it", async () => {
  loaders.nuevo.mockResolvedValue(nuevo);
  mockParams = { amigo: id(3) };
  await show(<NuevoRetoScreen />);
  await screen.findByText("Retar a Beto");
  expect(screen.getByLabelText("Enviar reto").props.accessibilityState.disabled).toBe(true);
  await press("Tu hábito: Elige un hábito");
  await press("Leer");
  await act(async () => void fireEvent.changeText(screen.getByLabelText("Multa por falla (CLP)"), "2500"));
  mockCall.mockResolvedValue({ ok: false, code: "exists", existingId: id(9), error: "Ya tienes un reto con esta persona." });
  await press("Enviar reto a Beto");
  expect(mockCall).toHaveBeenCalledWith("retos.proposeChallenge", { rivalId: id(3), habitId: id(4), frequency: { type: "weekly", target: 4 }, weeks: 4, fineAmount: 2500, stakeNote: null, stake: "money" });
  await screen.findByText("Ya tienes un reto con @beto");
  await press("Ver reto");
  expect(mockRouter.push).toHaveBeenCalledWith(`/retos/${id(9)}`);
});

const grid = activityGrid([], "2026-12-29");
const detail: load.Detail = {
  state: "open", id: id(1), active: true, statusLabel: "Activo", title: "Leer con Beto", moreLabel: null, subtitle: "Semana 1 de 4", iWon: false, other: "Beto", today: "2026-12-29", weekly: true, closesLabel: "Cierra dom 23:59",
  me: { src: null, preset: 1 }, them: { src: null, preset: 2 },
  bars: [{ id: id(2), name: "Leer · Correr", startsLabel: null, target: 3, mine: { done: 1, color: "arena" }, theirs: { done: 2, color: "salvia" } }],
  pending: [{ id: id(6), status: "proposed", pendingFor: "them", myName: "Agua", theirName: "", target: 3, requiresPhoto: false, startsOn: null }],
  myHabits: [], canAddItem: true, hasPhotos: true, photosLabel: "Última foto de Beto", photosPending: true,
  photos: [{ id: id(7), path: "p.jpg", url: "http://x/p.jpg?token=1", who: "Correr", when: "hoy 10:00", createdAt: new Date(Date.now() - 3_600_000).toISOString(), duplicate: true }],
  rejectedByMe: 0, rejectedByOther: 1, activity: { mine: { value: 2, unit: "days" }, theirs: null, mineGrid: grid, theirsGrid: null }, headToHead: { won: 1, lost: 0 },
  fine: 2500, stakeNote: null, balance: 2500, balanceCaption: "Beto te debe", rejectedMine: [], history: [{ start: "2026-12-14", n: 1, label: "Semana 1", summary: "Beto no cumplió", debt: { amount: 2500, paid: false } }],
  canEdit: true, canDelete: true, cancelRequestedByMe: false, cancelRequestedByOther: false,
};

it("the detail: progress, a photo that can be rejected, and asking to cancel", async () => {
  loaders.reto.mockReturnValue(async () => detail);
  mockParams = { id: id(1) };
  await show(<RetoScreen />);
  await screen.findByText("Leer con Beto");
  for (const t of ["2 de 3", "Foto repetida", "Cierra dom 23:59", "Beto no cumplió", "3 por semana · Esperando a Beto"]) expect(screen.getByText(t)).toBeTruthy();
  expect(screen.getByLabelText("Rechazar foto")).toBeTruthy();
  await press("Retirar");
  expect(mockCall).toHaveBeenLastCalledWith("retos.withdrawChallengeItem", id(6));
  mockCall.mockResolvedValue({ ok: true, cancelled: false });
  await press("Pedir cancelar el reto");
  await press("Pedir cancelar");
  expect(mockCall).toHaveBeenLastCalledWith("retos.requestCancel", id(1));
  await screen.findByText("Pediste cancelar el reto. Falta que Beto lo confirme.");
});

it("a proposed challenge has no detail: back to Retos", async () => {
  loaders.reto.mockReturnValue(async () => ({ state: "list" as const }));
  mockParams = { id: id(1) };
  await show(<RetoScreen />);
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith("/retos"));
});

it("editing saves the new terms and goes back; a refusal stays with its message", async () => {
  loaders.editar.mockReturnValue(async () => ({
    back: `/retos/${id(1)}`, backLabel: "Reto",
    form: { id: id(1), otherName: "Beto", frequency: { type: "weekly", target: 3 }, weeks: 4, minWeeks: 2, fineAmount: 2500, stakeNote: "", stakeCategory: "money", frequencyLocked: true, severalItems: false, doneHref: `/retos/${id(1)}` },
  }));
  mockParams = { id: id(1) };
  await show(<EditarRetoScreen />);
  await press("Más: Duración en semanas");
  mockCall.mockResolvedValueOnce({ ok: false, error: "Este reto ya no existe." });
  await press("Guardar");
  await screen.findByText("Este reto ya no existe.");
  await press("Guardar");
  expect(mockCall).toHaveBeenLastCalledWith("retos.updateChallenge", { id: id(1), frequency: { type: "weekly", target: 3 }, weeks: 5, fineAmount: 2500, stakeNote: null, stake: "money" });
  expect(mockRouter.dismissTo).toHaveBeenCalledWith(`/retos/${id(1)}`);
});

it("a debt is marked by who collects", async () => {
  loaders.deudas.mockResolvedValue({
    totalLine: "+$2.500 a tu favor", funds: { owed: [], administered: [] },
    friends: [{ id: id(3), fullName: "Beto Prueba", src: null, preset: 1, deleted: false, title: "Beto te debe $2.500", sub: "Reto Correr · semana 1", payable: id(8) }],
    history: [{ id: id(8), who: "Beto", to: "tú", reason: "Correr · semana 1", amount: 2500, paid: false, action: null }],
  });
  await show(<DeudasScreen />);
  await press("Marcar como pagada");
  expect(mockCall).toHaveBeenCalledWith("deudas.setDebtPaid", id(8), true);
});

it("a practice starts with the defaults", async () => {
  loaders.practica.mockResolvedValue({ habits: [{ id: id(4), name: "Leer" }], open: null });
  await show(<PracticaScreen />);
  await press("Empezar la práctica");
  expect(mockCall).toHaveBeenCalledWith("practica.startPractice", { habitId: id(4), target: 3, weeks: 1, fineAmount: 1000, stakeNote: null, stake: "money" });
});
