import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PomodoroBanner } from "./PomodoroBanner";
import { PomodoroScreen } from "./PomodoroScreen";
import { clearPomodoro, engineFor } from "./wiring";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 25, 15, 0, 0);
const mockSend = jest.fn();
const mockOpen = jest.fn();
let mockUuid = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${++mockUuid}` }));
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: true }),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: async () => null,
}));
jest.mock("expo-keep-awake", () => ({ activateKeepAwakeAsync: jest.fn(async () => undefined), deactivateKeepAwake: jest.fn(async () => undefined) }));
jest.mock("expo-router", () => ({
  useFocusEffect: (fn: () => void) => jest.requireActual("react").useEffect(fn, [fn]),
  useLocalSearchParams: () => ({ id: "h1" }),
  useRouter: () => ({ dismissTo: jest.fn(), canGoBack: () => true, back: jest.fn() }),
}));
jest.mock("../nav/open-path", () => ({ useOpen: () => mockOpen }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../api/actions", () => ({ ActionError: class extends Error {}, actions: { tiempo: { sendPomodoroBlock: (...a: unknown[]) => mockSend(...a) } } }));
jest.mock("../data/wiring", () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock("../hoy/poke", () => ({ pokeHoySync: jest.fn() }));
const mockSaved = (data: unknown) => ({ data, savedAt: 1, refreshing: false, failed: false, refresh: async () => undefined });
jest.mock("../data/viewer", () => ({ useViewer: () => mockSaved({ timezone: "UTC" }) }));
jest.mock("../data/use-saved", () => ({ useSaved: () => mockSaved({ id: "h1", name: "Estudiar", preset: "study", minutes: 30, day: "2026-11-25" }) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const pass = (ms: number) => act(async () => { jest.setSystemTime(Date.now() + ms); await jest.advanceTimersByTimeAsync(1000); });

describe("Medir tiempo", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    clearPomodoro();
    mockSend.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it("runs a focus, pauses it, sends the block when it ends and starts the break", async () => {
    mockSend.mockResolvedValue({ ok: true, credited: true, totalMinutes: 55 });
    await show(<PomodoroScreen />);
    expect(screen.getByText("Hoy: 30 min")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Qué estudiaste (opcional)"), "Cálculo");
    await fireEvent.press(screen.getByText("Empezar foco"));
    expect(screen.getByText("Foco · ronda 1 de 4")).toBeTruthy();
    expect(screen.getByText("25:00")).toBeTruthy();
    await fireEvent.press(screen.getByText("Pausar"));
    await pass(10 * MIN);
    expect(screen.getByText("En pausa.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reanudar"));
    await pass(25 * MIN);
    expect(mockSend).toHaveBeenCalledWith("h1", expect.objectContaining({ minutes: 25 }), "Cálculo");
    expect(screen.getByText("Descanso")).toBeTruthy();
    expect(screen.getByText("Sumamos 25 min a Estudiar.")).toBeTruthy();
  });

  it("the mode changes only while nothing runs, and a timer out of range does not start", async () => {
    await show(<PomodoroScreen />);
    await fireEvent.press(screen.getByLabelText("Temporizador"));
    await fireEvent.press(screen.getByLabelText("Otro"));
    await fireEvent.changeText(screen.getByLabelText("Minutos (1 a 90)"), "200");
    await fireEvent.press(screen.getByText("Empezar"));
    expect(screen.getByText("Elige entre 1 y 90 minutos.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Minutos (1 a 90)"), "7");
    await fireEvent.press(screen.getByText("Empezar"));
    expect(screen.getByText("07:00")).toBeTruthy();
    expect(screen.getByText("Termina la sesión para cambiar de modo.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Cronómetro"));
    expect(engineFor("u1", "h1").get().s.mode).toBe("timer");
  });

  it("Hoy's banner follows the running timer, and offers to discard the blocks of a habit that is gone", async () => {
    mockSend.mockResolvedValue({ ok: false, error: "", retry: true });
    const engine = engineFor("u1", "h1", "Estudiar");
    engine.start();
    const banner = (habits: { id: string; name: string }[]) => <SafeAreaProvider initialMetrics={metrics}><PomodoroBanner userId="u1" timeZone="UTC" habits={habits} /></SafeAreaProvider>;
    await render(banner([{ id: "h1", name: "Estudiar" }]));
    await pass(5 * MIN - 1000);
    expect(screen.getByText("20:00")).toBeTruthy();
    await fireEvent.press(screen.getByText("Pomodoro en curso · Estudiar"));
    expect(mockOpen).toHaveBeenCalledWith("/habitos/h1/pomodoro");
    await act(async () => engine.finish());
    expect(screen.getByText("Pendiente de sumar · Estudiar")).toBeTruthy();
    await screen.rerender(banner([]));
    await fireEvent.press(screen.getByText("Descartar"));
    expect(screen.queryByText("Descartar")).toBeNull();
    expect(engine.get().s.pending).toEqual([]);
  });
});
