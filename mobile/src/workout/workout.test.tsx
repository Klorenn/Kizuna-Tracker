import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { LocalDate } from "@/domain/types";
import { clearHoy, readOutbox } from "../hoy/store";
import { clearWorkoutDrafts } from "./draft";
import { RoutineManager } from "./RoutineManager";
import { WorkoutLogger } from "./WorkoutLogger";

const mockBack = jest.fn();
const mockActions = { saveWorkout: jest.fn(), deleteWorkout: jest.fn(), saveRoutine: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => ({ canGoBack: () => true, back: mockBack, push: jest.fn(), replace: jest.fn() }) }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../api/actions", () => ({ ActionError: class extends Error {}, ActionRedirect: class extends Error {}, actions: { get entrenamiento() { return mockActions; }, get rutinas() { return mockActions; } } }));
jest.mock("../hoy/engine", () => ({ syncHoy: async () => "pending" }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { fetch: async () => ({ isConnected: true, isInternetReachable: true }) }, addEventListener: () => () => undefined }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
jest.mock("../map/OutingMap", () => ({ OutingMap: () => null }));
jest.mock("../map/api", () => ({ searchPlaces: jest.fn() }));
jest.mock("expo-location", () => ({}));

const exercise = (id: string, name: string) => ({ id, name, group: "legs" as const, own: false, archived: false });
const exercises = [exercise("sq", "Sentadilla"), exercise("dl", "Peso muerto"), exercise("lp", "Prensa")];
const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}><SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider></QueryClientProvider>);
const history = [{ date: "2026-12-20" as LocalDate, dayTypes: ["legs" as const], exercises: [{ exerciseId: "sq", sets: [{ reps: 8, kg: 42.5 }] }] }];
const logger = (initial: React.ComponentProps<typeof WorkoutLogger>["initial"] = null) => (
  <WorkoutLogger target={{ habitId: "h1", day: "2026-12-29", zone: "UTC" }} date={"2026-12-29" as LocalDate} backHref="/habitos/h1" exercises={exercises} initial={initial} history={history} routines={[{ id: "r1", name: "Pierna A", exerciseIds: ["sq", "dl"] }]} initialRoutineId={null} />
);
const REPS = "Repeticiones de la serie 1 de Sentadilla";

beforeEach(() => {
  jest.clearAllMocks();
  clearWorkoutDrafts();
  clearHoy();
});

it("starts from a routine with the last sets, marks a missing weight, saves and goes back", async () => {
  await show(logger());
  await fireEvent.press(screen.getByLabelText("Pierna"));
  expect(screen.getByText("Repetir último de Pierna")).toBeTruthy();
  await fireEvent.press(screen.getByText("Elegir rutina"));
  await fireEvent.press(screen.getByText("Pierna A"));
  expect(screen.getByLabelText(REPS).props.value).toBe("8");
  await fireEvent.changeText(screen.getByLabelText("Repeticiones de la serie 1 de Peso muerto"), "5");
  await fireEvent.press(screen.getByText("Guardar"));
  expect(screen.getByText("Escribe el peso de cada serie (0 si es tu peso corporal).")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Peso en kilos de la serie 1 de Peso muerto"), "100,5");
  await fireEvent.press(screen.getByLabelText("Agregar serie a Peso muerto"));
  await fireEvent.press(screen.getByText("Guardar"));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
  expect(readOutbox("u1")?.ops).toMatchObject([{ kind: "log", habitId: "h1", day: "2026-12-29", entry: { type: "workout", draft: { dayTypes: ["legs"], exercises: [{ exerciseId: "sq", sets: [{ reps: 8, kg: 42.5 }] }, { exerciseId: "dl", sets: [{ reps: 5, kg: 100.5 }, { reps: 5, kg: 100.5 }] }] },
    place: { venue: "home", here: null }, routineId: "r1" } }]);
});

it("what was typed survives leaving the screen, unless the saved workout changed meanwhile or it was saved", async () => {
  const saved = { dayTypes: ["legs" as const], exercises: [{ exerciseId: "sq", sets: [{ reps: 8, kg: 40 }] }] };
  const first = await show(logger(saved));
  await fireEvent.changeText(screen.getByLabelText(REPS), "12");
  await first.unmount();
  const second = await show(logger(saved));
  expect(screen.getByLabelText(REPS).props.value).toBe("12");
  await second.unmount();
  const third = await show(logger({ ...saved, exercises: [{ exerciseId: "sq", sets: [{ reps: 9, kg: 40 }] }] }));
  expect(screen.getByLabelText(REPS).props.value).toBe("9");
  await third.unmount();
  await show(logger(saved));
  expect(screen.getByLabelText(REPS).props.value).toBe("8");
});

it("the routine editor adds from the picker, reorders and saves", async () => {
  mockActions.saveRoutine.mockResolvedValue({ ok: true, id: "r2" });
  await show(<RoutineManager routines={[]} exercises={exercises} />);
  await fireEvent.press(screen.getByText("Nueva rutina"));
  await fireEvent.changeText(screen.getByLabelText("Nombre de la rutina"), "Pierna B");
  for (const name of ["Sentadilla", "Prensa"]) {
    await fireEvent.press(screen.getByText("Agregar ejercicio"));
    await fireEvent.changeText(screen.getByLabelText("Buscar"), name.toUpperCase());
    await fireEvent.press(screen.getByText(name));
  }
  await fireEvent.press(screen.getByLabelText("Subir Prensa"));
  await fireEvent.press(screen.getByText("Guardar"));
  await waitFor(() => expect(screen.queryByText("Guardar")).toBeNull());
  expect(mockActions.saveRoutine).toHaveBeenCalledWith({ id: null, name: "Pierna B", exerciseIds: ["lp", "sq"] });
});
