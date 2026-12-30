import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { localDate } from "@/domain/dates";
import type { HabitInput } from "@/domain/today";
import { HoyScreen } from "./HoyScreen";
import { addRefusal, clearHoy, readOutbox, writeSnapshot } from "./store";
import type { HoySnapshot } from "./types";
import { supabase } from "../lib/supabase";

let mockConnected = false;
const mockPush = jest.fn();
const mockSync = jest.fn(async () => "done");
let mockExtras: unknown;
const mockNetListeners: Array<(state: { isConnected: boolean | null }) => void> = [];
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock("./engine", () => ({ syncHoy: () => mockSync() }));
jest.mock("../data/use-saved", () => ({
  useSaved: (key: string[]) => ({ data: key[0] === "hoy-extras" ? mockExtras : undefined, savedAt: null, refreshing: false, failed: false, refresh: async () => {} }),
}));
jest.mock("../api/use-action", () => ({ useAction: () => ({ run: jest.fn(async () => true), pending: false, error: null, setError: jest.fn() }) }));
jest.mock("../pomodoro/PomodoroBanner", () => ({ PomodoroBanner: () => null }));
jest.mock("../logs/TimeSheet", () => ({ TimeSheet: () => null }));
jest.mock("../logs/CardioSheet", () => ({ CardioSheet: () => null }));
jest.mock("../logs/QuantitySheet", () => ({ QuantitySheet: () => null }));
jest.mock("../logs/BookDoneSheet", () => ({ BookDoneSheet: () => null }));
jest.mock("../logs/ReadingDoneSheet", () => ({ ReadingDoneSheet: () => null }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "11111111-1111-4111-8111-111111111111" }));
jest.mock("../lib/supabase", () => ({ supabase: jest.fn() }));
const mockTakeProofPhoto = jest.fn();
jest.mock("./photo", () => ({
  takeProofPhoto: (...args: unknown[]) => mockTakeProofPhoto(...args),
  recoverProofPhoto: jest.fn(async () => null),
  forgetPhoto: jest.fn(async () => {}),
}));
jest.mock("../auth/session", () => ({
  useSession: () => ({ session: { user: { id: "user-1" } }, state: { status: "signedIn" } }),
}));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: async () => ({ isConnected: mockConnected }),
  },
  addEventListener: (cb: (state: { isConnected: boolean | null }) => void) => {
    mockNetListeners.push(cb);
    return () => {
      const i = mockNetListeners.indexOf(cb);
      if (i >= 0) mockNetListeners.splice(i, 1);
    };
  },
}));

const USER = "user-1";
const ZONE = "America/Santiago";
const ENTRY = "11111111-1111-4111-8111-111111111111";
const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

function habit(partial: Partial<HabitInput> & Pick<HabitInput, "id" | "name">): HabitInput {
  return {
    icon: "target",
    visibility: "private",
    requires_photo: false,
    frequency_type: "daily",
    target_per_week: null,
    log_type: "none",
    ...partial,
  };
}

function snap(habits: HabitInput[]): HoySnapshot {
  return {
    userId: USER,
    savedAt: "2026-12-18T15:04:00.000Z",
    today: localDate(new Date(), ZONE),
    timeZone: ZONE,
    habits,
    items: [],
    itemChecks: [],
    todayCheckins: [],
    checkins: [],
    logs: {},
    quantity: {},
    freezes: null,
  };
}

function renderHoy() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HoyScreen />
    </SafeAreaProvider>,
  );
}

async function settleNet() {
  await act(async () => {
    for (const cb of [...mockNetListeners]) cb({ isConnected: mockConnected });
  });
}

describe("HoyScreen", () => {
  beforeEach(() => {
    mockConnected = false;
    mockNetListeners.length = 0;
    mockPush.mockClear();
    mockSync.mockClear();
    mockExtras = undefined;
    mockTakeProofPhoto.mockReset();
    (supabase as jest.Mock).mockClear();
    clearHoy();
  });

  it("with nothing stored, opens an empty Hoy and does not call Supabase", async () => {
    await renderHoy();
    expect(screen.getByText("Todavía no hay hábitos en este teléfono. Se guardan cuando haya internet.")).toBeTruthy();
    expect(supabase).not.toHaveBeenCalled();
  });

  it("paints the habit name from the store and does not call Supabase", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    await renderHoy();
    expect(screen.getByText("Caminar")).toBeTruthy();
    expect(screen.getByText("Tus hábitos de hoy")).toBeTruthy();
    expect(screen.getByText("0 de 1 hechos")).toBeTruthy();
    expect(supabase).not.toHaveBeenCalled();
  });

  it("a tap on a simple habit queues a check without a network, and it is still there after a remount", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    const view = await renderHoy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Caminar" }));
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ kind: "check", habitId: "h1", op: "check" })]);
    expect(supabase).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Caminar" }).props.accessibilityState).toEqual({ checked: true });
    await act(async () => {
      view.unmount();
    });
    await renderHoy();
    expect(screen.getByRole("checkbox", { name: "Caminar" }).props.accessibilityState).toEqual({ checked: true });
    expect(readOutbox(USER)?.ops).toHaveLength(1);
  });

  it("a tap on a photo habit stores the JPEG and queues it without a network", async () => {
    mockTakeProofPhoto.mockResolvedValue({ uri: "file:///hoy-photos/gym.jpg" });
    writeSnapshot(snap([habit({ id: "h-photo", name: "Con foto", requires_photo: true })]));
    await renderHoy();
    await fireEvent.press(screen.getByRole("button", { name: "Foto: Con foto" }));
    expect(mockTakeProofPhoto).toHaveBeenCalled();
    expect(readOutbox(USER)?.ops).toEqual([
      expect.objectContaining({ kind: "photo", habitId: "h-photo", uri: "file:///hoy-photos/gym.jpg", op: "check" }),
    ]);
    expect(supabase).not.toHaveBeenCalled();
    expect(screen.getByText("Con foto")).toBeTruthy();
    expect(screen.getByText("Guardada · se envía sola")).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("a queued photo can be undone, and the habit is open again", async () => {
    mockTakeProofPhoto.mockResolvedValue({ uri: "file:///hoy-photos/gym.jpg" });
    writeSnapshot(snap([habit({ id: "h-photo", name: "Con foto", requires_photo: true })]));
    await renderHoy();
    await fireEvent.press(screen.getByRole("button", { name: "Foto: Con foto" }));
    expect(readOutbox(USER)?.ops).toHaveLength(1);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Con foto" }));
    expect(readOutbox(USER)?.ops).toEqual([]);
    expect(screen.queryByText("Guardada · se envía sola")).toBeNull();
    expect(screen.getByText("Foto")).toBeTruthy();
  });

  it("a new day with no network opens empty and takes taps", async () => {
    writeSnapshot({
      ...snap([habit({ id: "h1", name: "Caminar" })]),
      today: "2026-12-01",
      todayCheckins: [{ id: "c", habit_id: "h1" }],
      checkins: [{ habit_id: "h1", local_date: "2026-12-01" }],
    });
    await renderHoy();
    const box = screen.getByRole("checkbox", { name: "Caminar" });
    expect(box.props.accessibilityState).toEqual({ checked: false });
    await fireEvent.press(box);
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ habitId: "h1", day: localDate(new Date(), ZONE) })]);
  });

  it("a saved day later than the clock is shown as another day and takes no taps", async () => {
    writeSnapshot({ ...snap([habit({ id: "h1", name: "Caminar" })]), today: "2999-01-01" });
    await renderHoy();
    expect(screen.getByText("Estos datos son de otro día")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Caminar" }));
    expect(readOutbox(USER)?.ops ?? []).toEqual([]);
  });

  it("a refused change names the habit and the reason until it is dismissed", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    addRefusal(USER, { id: "r1", habitId: "h1", name: "Caminar", reason: "Este hábito pide una foto de prueba.", at: "2026-12-18T10:00:00.000Z" });
    await renderHoy();
    expect(screen.getByText("Caminar: no se guardó. Este hábito pide una foto de prueba.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Entendido: Caminar" }));
    expect(screen.queryByText(/no se guardó/)).toBeNull();
  });

  it("plus on a quantity habit raises the total and leaves an add with its entryId", async () => {
    writeSnapshot(
      snap([
        habit({
          id: "h3",
          name: "Agua",
          icon: "drop",
          log_type: "quantity",
          quantity_unit: "times",
          quantity_label: null,
          quantity_target: 8,
          quantity_step: 1,
          quantity_display: "base",
          glass_ml: null,
        }),
      ]),
    );
    await renderHoy();
    expect(screen.getByText("0 de 8 veces")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Sumar 1 vez"));
    expect(screen.getByText("1 de 8 veces")).toBeTruthy();
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ kind: "quantity", op: "add", habitId: "h3", entryId: ENTRY })]);
  });

  it("the name opens the habit, and a tap on it marks nothing", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    await renderHoy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver Caminar" }));
    expect(mockPush).toHaveBeenCalledWith("/habitos/h1");
    expect(readOutbox(USER)).toBeNull();
  });

  it.each(["reading", "watch", "cardio", "time"] as const)("the box of a %s habit marks the day offline", async (log_type) => {
    writeSnapshot(snap([habit({ id: "h1", name: "Mi hábito", log_type })]));
    await renderHoy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Mi hábito" }));
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ kind: "check", op: "check", habitId: "h1" })]);
  });

  it("a workout without network marks nothing", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Fuerza", log_type: "workout" })]));
    await renderHoy();
    await settleNet();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Fuerza" }));
    expect(readOutbox(USER)).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([true, false])("a workout with network opens its log only if the check-in was saved (%s)", async (saved) => {
    mockConnected = true;
    const base = snap([habit({ id: "h1", name: "Fuerza", log_type: "workout" })]);
    writeSnapshot(base);
    await renderHoy();
    await settleNet();
    if (saved) mockSync.mockImplementationOnce(async () => (writeSnapshot({ ...base, todayCheckins: [{ id: "c1", habit_id: "h1" }] }), "done"));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Fuerza" }));
    expect(mockSync).toHaveBeenCalledTimes(1);
    if (saved) expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/habitos/h1/entrenamiento"));
    else expect(mockPush).not.toHaveBeenCalled();
  });

  it("undoing a day with a log asks first", async () => {
    writeSnapshot({
      ...snap([habit({ id: "h1", name: "Estudiar", log_type: "time" })]),
      todayCheckins: [{ id: "c1", habit_id: "h1" }],
      checkins: [{ habit_id: "h1", local_date: localDate(new Date(), ZONE) }],
      logs: { h1: [{ kind: "time", minutes: 30, topic: null }] },
    });
    await renderHoy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Estudiar" }));
    expect(screen.getByText("¿Deshacer el hábito de hoy?")).toBeTruthy();
    expect(readOutbox(USER)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Deshacer" }));
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ kind: "check", op: "undo" })]);
  });

  it("completing the day celebrates once, not when it opens already complete", async () => {
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    const first = await renderHoy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Caminar" }));
    expect(screen.getByText("Día completo")).toBeTruthy();
    await act(async () => first.unmount());
    await renderHoy();
    expect(screen.queryByText("Día completo")).toBeNull();
  });

  it("shows what surrounds the list: month, trip, scheduled, archived and the group of a habit", async () => {
    mockExtras = {
      month: 3, trip: { tripId: "t1", name: "Sur" }, hasFriend: true, hasPush: true, totalCheckins: 9, archivedCount: 2,
      scheduled: [{ id: "h9", name: "Correr", icon: "target", starts_on: "2999-01-01" }], groups: { h1: { name: "Los del cerro", color: "salvia" } },
    };
    writeSnapshot(snap([habit({ id: "h1", name: "Caminar" })]));
    await renderHoy();
    for (const text of ["Este mes", "Viaje · Sur", "Programados", "Correr", "Ver 2 hábitos archivados", "Los del cerro"]) expect(screen.getByText(text)).toBeTruthy();
  });

  it("with no habits yet, offers the one-tap starters", async () => {
    writeSnapshot(snap([]));
    await renderHoy();
    expect(screen.getByText("Elige tu primer hábito")).toBeTruthy();
  });
});
