import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { customDraft } from "@/domain/presets";
import { addDays, localDate } from "@/domain/dates";
import { monthOf, shiftMonth } from "@/domain/calendar";
import type { HabitDay } from "@/lib/calendar-days";
import { ArchivedScreen } from "./ArchivedScreen";
import type { HabitDetail } from "./data";
import { EditHabitScreen } from "./HabitFormScreens";
import { HabitForm } from "./HabitForm";
import { HabitScreen } from "./HabitScreen";
import { MetasScreen } from "./MetasScreen";
import { MonthCalendar } from "./MonthCalendar";
import { show } from "./testing";

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: "h1" }) }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
const mockCall = jest.fn();
jest.mock("../api/actions", () => {
  const group = (g: string) => new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => mockCall(`${g}.${fn}`, ...args) });
  return { ActionError: class extends Error {}, ActionRedirect: class extends Error {}, actions: new Proxy({}, { get: (_t, g: string) => group(g) }) };
});
const mockLoad = { detail: jest.fn(), month: jest.fn(), months: jest.fn(), draft: jest.fn(), archived: jest.fn(), metas: jest.fn() };
jest.mock("./data", () => ({
  loadHabitDetail: () => mockLoad.detail(),
  loadHabitMonth: (_c: unknown, _u: string, _id: string, m: string) => mockLoad.month(m),
  loadHabitMonths: () => mockLoad.months(),
  loadHabitDraft: () => mockLoad.draft(),
  loadArchived: () => mockLoad.archived(),
  loadMetas: () => mockLoad.metas(),
}));

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
const today = localDate(new Date(), "UTC");
const yesterday = addDays(today, -1);
const day = (status: HabitDay["status"]): HabitDay => ({ habitId: "h1", status, time: null, items: null, photos: [], rejectReason: null, log: null });
const habit = { id: "h1", name: "Leer", color: "indigo" as const, icon: "book" };

beforeEach(() => {
  jest.clearAllMocks();
  mockCall.mockResolvedValue({ ok: true });
});

describe("HabitForm", () => {
  it("refuses a habit without a name, then creates the draft and goes back to Hoy", async () => {
    await show(<HabitForm initial={customDraft()} today="2026-12-29" />);
    await press("Crear hábito");
    expect(screen.getByText("Ponle un nombre al hábito.")).toBeTruthy();
    expect(mockCall).not.toHaveBeenCalled();

    await press("Gym");
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Pesas");
    await fireEvent.press(screen.getByRole("radio", { name: "Días fijos" }));
    await press("Crear hábito");
    expect(mockCall).toHaveBeenCalledWith("habitos.createHabit", expect.objectContaining({ name: "Pesas", preset: "gym", logType: "workout", frequency: { type: "daily", weekdays: [1, 2, 3, 4, 5] } }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/");
  });

  it("a step turns the detailed log off, and a second quantity preset shows its own goal", async () => {
    await show(<HabitForm initial={customDraft()} today="2026-12-29" />);
    await press("Agua");
    expect(screen.getByLabelText("Meta diaria (vasos)").props.value).toBe("8");
    await press("Caminar");
    expect(screen.getByLabelText("Meta diaria").props.value).toBe("8000");
    await press("Agregar paso");
    expect(screen.queryByLabelText("Meta diaria")).toBeNull();
    expect(screen.getByRole("radio", { name: "Lectura" })).toBeDisabled();
  });
});

describe("MonthCalendar", () => {
  const month = monthOf(yesterday);
  const calendar = (status: HabitDay["status"], onMonth = jest.fn()) => (
    <MonthCalendar month={month} today={today} habits={[habit]} days={{ [yesterday]: [day(status)] }} mode="single" prev={shiftMonth(month, -1)} next={null} onMonth={onMonth} yesterdayOpen />
  );

  it("marks yesterday from its day sheet", async () => {
    await show(calendar("none"));
    await press(/Leer no registrado$/);
    await press("Marcar Leer");
    expect(mockCall).toHaveBeenCalledWith("habitos.checkInOn", "h1", yesterday);
  });

  it("undoes yesterday, and shows why when the server refuses", async () => {
    mockCall.mockResolvedValue({ ok: false, error: "Ya no se puede." });
    await show(calendar("done"));
    await press(/Leer hecho$/);
    await press("Deshacer Leer");
    expect(mockCall).toHaveBeenCalledWith("habitos.undoCheckIn", "h1", "yesterday");
    expect(await screen.findByText("Ya no se puede.")).toBeTruthy();
  });

  it("the arrows ask for the month and stop at the end", async () => {
    const onMonth = jest.fn();
    await show(calendar("none", onMonth));
    await press("Mes anterior");
    expect(onMonth).toHaveBeenCalledWith(shiftMonth(month, -1));
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
  });
});

describe("HabitScreen", () => {
  const detail: HabitDetail = {
    ...habit, visibility: "friends", requiresPhoto: false, logType: "none", frequency: { type: "daily" }, timezone: "UTC", today,
    earliest: shiftMonth(monthOf(today), -2), streaks: { current: 3, best: 9, unit: "days" }, weeks: [], goals: { ok: true, goals: [] }, progress: null,
  };

  it("shows the habit, reads the month asked for and archives it", async () => {
    mockLoad.detail.mockResolvedValue(detail);
    mockLoad.month.mockResolvedValue({});
    await show(<HabitScreen />);
    expect(await screen.findByText("Leer")).toBeTruthy();
    expect(screen.getByLabelText("9 días")).toBeTruthy();
    await press("Mes anterior");
    await waitFor(() => expect(mockLoad.month).toHaveBeenCalledWith(shiftMonth(monthOf(today), -1)));
    await press("Archivar hábito");
    await press("Archivar");
    expect(mockCall).toHaveBeenCalledWith("habitos.archiveHabit", "h1");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/");
  });

  it("a refused visibility goes back to the stored one", async () => {
    mockLoad.detail.mockResolvedValue(detail);
    mockLoad.month.mockResolvedValue({});
    mockCall.mockResolvedValue({ ok: false, error: "No se pudo." });
    await show(<HabitScreen />);
    await fireEvent.press(await screen.findByRole("radio", { name: "Público" }));
    expect(mockCall).toHaveBeenCalledWith("habitos.setHabitVisibility", "h1", "public");
    expect(await screen.findByText("No se pudo.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Amigos" })).toBeChecked();
  });

  it("a habit that is not there says so", async () => {
    mockLoad.detail.mockResolvedValue(null);
    mockLoad.month.mockResolvedValue({});
    await show(<HabitScreen />);
    expect(await screen.findByText("Esta página no existe")).toBeTruthy();
  });
});

it("EditHabitScreen starts from the fresh read, not from the saved copy", async () => {
  const saved = (name: string) => ({ draft: { ...customDraft(), name }, scheduled: false, lockedReason: null, timezone: "UTC" });
  let answer: (v: unknown) => void = () => undefined;
  mockLoad.draft.mockReturnValue(new Promise((r) => (answer = r)));
  await show(<EditHabitScreen />, (client) => client.setQueryData(["u1", "habito-editar", "h1"], saved("Viejo"), { updatedAt: 1000 }));
  expect(screen.queryByLabelText("Nombre")).toBeNull();
  await act(async () => answer(saved("Nuevo")));
  await waitFor(() => expect(screen.getByLabelText("Nombre").props.value).toBe("Nuevo"));
});

it("ArchivedScreen restores, and deletes only after the checkbox", async () => {
  mockLoad.archived.mockResolvedValue([{ id: "h1", name: "Leer", icon: "book" }]);
  await show(<ArchivedScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Restaurar Leer" }));
  expect(mockCall).toHaveBeenCalledWith("habitos.restoreHabit", "h1");
  await press("Eliminar Leer");
  expect(screen.getByRole("button", { name: "Eliminar para siempre" })).toBeDisabled();
  await fireEvent.press(screen.getByRole("checkbox"));
  await press("Eliminar para siempre");
  expect(mockCall).toHaveBeenCalledWith("habitos.deleteHabit", "h1", "archived");
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});

it("MetasScreen lists the goals, archives one and creates another", async () => {
  mockLoad.metas.mockResolvedValue({
    today: "2026-12-29", outings: { ok: true, completed: 0 }, habits: [{ id: "h1", name: "Leer" }],
    goals: [{ id: "g1", title: "Leer", kind: "weekly", current: 1, target: 4, status: "in_progress", color: "indigo", progressLabel: "1 de 4" }],
  });
  await show(<MetasScreen />);
  expect(await screen.findByText("1 de 4")).toBeTruthy();
  await press("Archivar meta Leer");
  expect(mockCall).toHaveBeenCalledWith("metas.archiveGoal", "g1");
  await press("Nueva meta");
  await fireEvent.changeText(screen.getByLabelText("Días por semana"), "3");
  await press("Crear meta");
  expect(mockCall).toHaveBeenCalledWith("metas.createGoal", { habitId: "h1", kind: "weekly", target: 3, deadline: null });
});
