import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { CantidadScreen } from "./CantidadScreen";
import { DistanciaScreen } from "./DistanciaScreen";
import { EjercicioScreen } from "./EjercicioScreen";
import { GimnasioScreen, GrupoScreen } from "./GimnasioScreen";
import { LecturaScreen } from "./LecturaScreen";
import { PesoScreen } from "./PesoScreen";
import { ResumenScreen } from "./ResumenScreen";
import { SeriesScreen } from "./SeriesScreen";
import { TiempoScreen } from "./TiempoScreen";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockCopies: Record<string, unknown> = {};
const mockAsked: string[] = [];
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush, canGoBack: () => true, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../lib/supabase", () => ({ supabase: jest.fn() }));
jest.mock("../data/viewer", () => ({ loadMe: jest.fn(), useViewer: () => ({ data: undefined }) }));
jest.mock("../data/use-saved", () => ({
  useSaved: (key: string[]) => {
    const k = key.slice(1, 3).join("/");
    mockAsked.push(k);
    return { data: mockCopies[k], savedAt: 1, refreshing: false, failed: false, refresh: jest.fn() };
  },
}));
// the calendar and the weigh-in list have their own tests in their areas
jest.mock("../habits/MonthCalendar", () => {
  const { Text } = jest.requireActual("react-native");
  return { MonthCalendar: (p: { month: string; mode: string; prev: string; onMonth: (m: string) => void }) => <Text onPress={() => p.onMonth(p.prev)}>{`calendario ${p.month} ${p.mode}`}</Text> };
});

const habitRow = (id: string, log_type: string, extra = {}) => ({ id, name: "Agua", color: "cielo", log_type, archived_at: null, quantity_unit: null, quantity_label: null, quantity_target: null, quantity_step: null, quantity_display: null, glass_ml: null, ...extra });
const copy = (kind: string, data: unknown, habits: unknown[] = []) => {
  mockCopies[`registros/${kind}`] = { timezone: "America/Santiago", habits, data };
};
const show = async (ui: ReactElement) => void (await render(ui));
const chart = (start: string) => screen.getByLabelText(new RegExp(`^${start}`)).props.accessibilityLabel as string;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-15T15:00:00Z"), doNotFake: ["setImmediate", "nextTick", "queueMicrotask", "setTimeout"] });
  mockParams = {};
  mockCopies = {};
  mockAsked.length = 0;
  mockPush.mockClear();
});
afterEach(() => jest.useRealTimers());

describe("Resumen", () => {
  const habit = (id: string, name: string) => ({
    ...habitRow(id, "none"), name, icon: "target", frequency_type: "daily", target_per_week: null, weekdays: null, created_at: "2026-10-05T12:00:00Z",
    requires_photo: false, logType: "none", frozen: [], first: "2026-10-05", dates: ["2026-12-13", "2026-12-14", "2026-12-15"],
  });
  const data = (habits: unknown[]) => ({
    timezone: "America/Santiago", hasPlus: false, freezes: { left: 1, allowance: 1 }, habits, cardsMonth: "2026-12",
    cards: [{ key: "pages", label: "Páginas", value: "120", caption: "Noviembre: 80", href: "/resumen/lectura" }],
  });

  it("every habit first; picking one shows its own charts and the month goes back inside its life", async () => {
    mockCopies["inicio/"] = mockCopies.inicio = data([habit("a", "Leer"), habit("b", "Correr")]);
    await show(<ResumenScreen />);
    expect(screen.getByText("Registros · Diciembre")).toBeTruthy();
    expect(chart("Check-ins por mes, todos")).toContain("Dic 6");
    await fireEvent.press(screen.getByLabelText("Leer"));
    expect(chart("Check-ins por mes")).toContain("Dic 3");
    expect(screen.getByText("Meta 7")).toBeTruthy();
    await fireEvent.press(screen.getByText("calendario 2026-12 single"));
    expect(screen.getByText("calendario 2026-11 single")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Ver por meses"));
    expect(screen.getByText("Últimos 3 meses")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Octubre 2026/));
    expect(screen.getByText("calendario 2026-10 single")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Páginas 120/));
    expect(mockPush).toHaveBeenCalledWith("/resumen/lectura");
  });

  it("without habits: the empty state and the private cards", async () => {
    mockCopies.inicio = data([]);
    await show(<ResumenScreen />);
    await fireEvent.press(screen.getByLabelText("Crear hábito"));
    expect(mockPush).toHaveBeenCalledWith("/habitos/nuevo");
    expect(screen.getByText("Páginas")).toBeTruthy();
  });
});

describe("detail views", () => {
  it("Lectura: the stepper changes the month, never past this one, and the range the months compared", async () => {
    copy("lectura", {
      books: [{ id: "b", title: "Dune", author: null, totalPages: 400, status: "reading", finishedOn: null }],
      entries: [{ date: "2026-11-10", bookId: "b", fromPage: 0, toPage: 40 }, { date: "2026-12-02", bookId: "b", fromPage: 40, toPage: 100 }],
    });
    await show(<LecturaScreen />);
    expect(screen.getByText("60 pág.")).toBeTruthy();
    expect(screen.getByLabelText("Mes siguiente").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText("Mes anterior"));
    expect(screen.getByText("40 pág.")).toBeTruthy();
    expect(chart("Páginas por mes").split(",")).toHaveLength(6);
    await fireEvent.press(screen.getByLabelText("12 meses"));
    expect(chart("Páginas por mes").split(",")).toHaveLength(12);
  });

  it("Tiempo opens on the month of the link", async () => {
    mockParams = { mes: "2026-11" };
    copy("tiempo", [{ date: "2026-11-10", habitId: "t", minutes: 90, topic: "Álgebra", pomodoros: 2 }]);
    await show(<TiempoScreen />);
    expect(screen.getByText("Álgebra")).toBeTruthy();
    expect(screen.getByText("Semanas de noviembre")).toBeTruthy();
  });

  it("Distancia is named after the one activity, and an empty month leads to the habit", async () => {
    copy("distancia", [{ id: "c", date: "2026-11-10", kind: "run", distanceM: 5000, durationS: 1500 }], [habitRow("h", "cardio")]);
    await show(<DistanciaScreen />);
    expect(screen.getByText("Trote")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Ir al hábito"));
    expect(mockPush).toHaveBeenCalledWith("/habitos/h");
  });

  it("Series lists what was watched this month", async () => {
    copy("series", {
      media: [{ id: "m", kind: "movie", title: "Alien", status: "finished", finishedOn: "2026-12-03", totalEpisodes: null, runtimeMin: 117 }],
      entries: [{ date: "2026-12-03", mediaId: "m", episodes: null, season: null, episodeTo: null, minutes: 117, completed: true }],
    });
    await show(<SeriesScreen />);
    expect(screen.getAllByText(/Alien/)).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText("Series y películas"));
    expect(mockPush).toHaveBeenCalledWith("/series");
  });

  it("Cantidad: its own unit and the days that met the goal; an unknown habit is not found", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    mockParams = { habitId: id };
    copy(`cantidad-${id}`, { entries: [{ date: "2026-12-02", amount: 2000 }], doneDates: ["2026-12-02"] }, [
      habitRow(id, "quantity", { quantity_unit: "ml", quantity_target: 2000, quantity_step: 250, quantity_display: "glasses", glass_ml: 250 }),
    ]);
    await show(<CantidadScreen />);
    expect(screen.getByText("Agua")).toBeTruthy();
    expect(chart("Promedio por día y por mes, en vasos")).toContain("Dic 8");
    expect(screen.getByText("Meta")).toBeTruthy();
    copy(`cantidad-${id}`, { entries: [], doneDates: [] });
    await show(<CantidadScreen />);
    expect(screen.getByText("Esta página no existe")).toBeTruthy();
  });

  it("Gimnasio opens a group keeping the month; the group opens an exercise", async () => {
    copy("gimnasio", {
      exercises: [{ id: "e", name: "Sentadilla", group: "legs" }],
      sets: [{ sessionId: "1", date: "2026-10-10", exerciseId: "e", reps: 5, kg: 80 }, { sessionId: "2", date: "2026-11-10", exerciseId: "e", reps: 5, kg: 90 }],
      visits: ["2026-10-10", "2026-11-10"],
    });
    mockParams = { mes: "2026-11" };
    await show(<GimnasioScreen />);
    await fireEvent.press(screen.getByText("Volumen 450 kg"));
    expect(mockPush).toHaveBeenCalledWith("/resumen/gimnasio/legs?mes=2026-11");
    mockParams = { mes: "2026-11", grupo: "legs" };
    await show(<GrupoScreen />);
    expect(screen.getByText("80 kg → 90 kg")).toBeTruthy();
    await fireEvent.press(screen.getByText("Sentadilla"));
    expect(mockPush).toHaveBeenCalledWith("/resumen/ejercicio/e");
  });

  it("Ejercicio shows the best mark and the last session", async () => {
    mockParams = { id: "e" };
    const set = (date: string, reps: number, kg: number) => ({ sessionId: date, date, exerciseId: "e", reps, kg });
    mockCopies["ejercicio/e"] = { exercise: { name: "Sentadilla", group: "legs" }, color: "rosa", sets: [set("2026-10-10", 5, 95), set("2026-11-10", 5, 90), set("2026-11-10", 3, 85)] };
    await show(<EjercicioScreen />);
    expect(screen.getByText("95 kg")).toBeTruthy();
    expect(screen.getByText("5 × 90 kg · 3 × 85 kg")).toBeTruthy();
  });

  it("Peso: the period cuts the entries, and the list grows with Ver más", async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: String(i), date: `2026-${i < 15 ? "12" : "01"}-${String((i < 15 ? 15 : 30) - i).padStart(2, "0")}`, kg: 70 + i / 10 }));
    mockCopies.peso = { timezone: "America/Santiago", rows };
    await show(<PesoScreen />);
    expect(screen.getByText("15")).toBeTruthy();
    expect(screen.queryByText("Ver más")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Todo"));
    expect(screen.getAllByLabelText(/^Borrar el registro/)).toHaveLength(20);
    await fireEvent.press(screen.getByText("Ver más"));
    expect(screen.getAllByLabelText(/^Borrar el registro/)).toHaveLength(30);
  });
});
