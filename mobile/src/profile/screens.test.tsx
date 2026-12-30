import { act, fireEvent, screen } from "@testing-library/react-native";
import { activityGrid, lastDays } from "@/lib/profile-view";
import { RELEASES } from "@/lib/releases";
import { show } from "../habits/testing";
import { syncHoy } from "../hoy/engine";
import { getLook } from "../look/store";
import { AjustesScreen } from "./AjustesScreen";
import { ComentariosScreen } from "./ComentariosScreen";
import { EliminarCuentaScreen } from "./EliminarCuentaScreen";
import { NovedadesScreen } from "./NovedadesScreen";
import { PerfilScreen } from "./PerfilScreen";

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useFocusEffect: () => undefined, useLocalSearchParams: () => ({}) }));
jest.mock("../auth/session", () => ({ useSession: () => ({ state: { status: "signedIn" }, session: null }) }));
jest.mock("../data/me", () => ({ useIsAdmin: () => false }));
jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://db", supabaseAnonKey: "x", apiUrl: "https://kizuna.app" }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { fetch: async () => ({ isConnected: true, isInternetReachable: true }) }, addEventListener: () => () => undefined }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));
jest.mock("../push/wiring", () => ({ pushRegistrar: { permission: async () => "ask", enable: async () => "granted" } }));
jest.mock("expo-alternate-app-icons", () => ({ supportsAlternateIcons: true, getAppIconName: () => null, setAlternateAppIcon: jest.fn() }));
const mockLogout = jest.fn(async () => undefined);
jest.mock("../auth/use-logout", () => ({ useLogout: () => mockLogout }));
let mockQueue: unknown[] = [];
jest.mock("../hoy/engine", () => ({ syncHoy: jest.fn() }));
jest.mock("../hoy/store", () => ({ ...jest.requireActual("../hoy/store"), readOutbox: () => ({ ops: mockQueue }) }));
const mockCall = jest.fn();
jest.mock("../api/actions", () => ({
  ...jest.requireActual("../api/actions"),
  actions: new Proxy({}, { get: (_t, g: string) => new Proxy({}, { get: (_u, f: string) => (...a: unknown[]) => mockCall(`${g}.${f}`, ...a) }) }),
}));

const today = "2026-12-16";
const profile = {
  id: "me", firstName: "Ana", lastName: "Soto", username: "ana", timezone: "America/Santiago", timezoneChangedAt: null, reminderTime: "21:00:00", createdAt: "2026-03-01T12:00:00Z",
  heightCm: 170, avatarPath: null, avatarUpdatedAt: null, avatarPreset: 3,
};
const perfil = {
  profile, today, record: { won: 2, lost: 1 }, debt: { caption: "Te deben", amount: "$5.000" }, freezes: { left: 1, allowance: 1 },
  progress: {
    streaks: { current: { value: 7, unit: "days" }, best: { value: 21, unit: "days" } },
    strip: [{ id: "h", name: "Leer", color: "salvia", streak: { value: 7, unit: "days" }, week: lastDays([today], today) }],
    activity: activityGrid([], today),
  },
  goals: null, body: [],
};
const ajustes = { profile, discoverable: true, notify: { streakRisk: true, weeklySummary: true, reminder: true, social: true }, devices: [], hasPlus: false };
const press = (label: string | RegExp) => act(async () => void fireEvent.press(screen.getByLabelText(label)));
const tap = (text: string | RegExp) => act(async () => void fireEvent.press(screen.getByText(text)));
const button = (name: string) => act(async () => void fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!));

beforeEach(() => {
  jest.clearAllMocks();
  mockQueue = [];
  mockCall.mockResolvedValue({ ok: true });
});

it("Perfil: figures and links; a part that could not be read offers a retry, not a zero", async () => {
  await show(<PerfilScreen />, (c) => c.setQueryData(["", "perfil"], perfil));
  expect(screen.getByText("Ana Soto")).toBeTruthy();
  expect(screen.getByLabelText(/^Racha actual: 7/)).toBeTruthy();
  expect(screen.getByLabelText("Retos ganados: 2")).toBeTruthy();
  expect(screen.getAllByText("No pudimos cargar esto. Inténtalo de nuevo.")).toHaveLength(1);
  await press(/^Deudas/);
  await press("Ajustes");
  expect(mockRouter.push.mock.calls).toEqual([["/deudas"], ["/perfil/ajustes"]]);
});

describe("Ajustes", () => {
  const open = (extra = {}) => show(<AjustesScreen />, (c) => c.setQueryData(["", "ajustes"], { ...ajustes, ...extra }));

  it("a switch flips at once and goes back when the save is refused", async () => {
    await open();
    mockCall.mockResolvedValue({ ok: false, error: "x" });
    await press("Resumen semanal");
    expect(mockCall).toHaveBeenCalledWith("perfil.setNotifyPref", "weekly_summary", false);
    expect(screen.getByText("No pudimos guardar los cambios. Inténtalo de nuevo.")).toBeTruthy();
    expect(screen.getByLabelText("Resumen semanal").props.accessibilityState.checked).toBe(true);
  });

  it("theme is free, a Plus colour is not, and nothing of it needs the network", async () => {
    await open();
    await tap("Oscuro");
    await act(async () => void fireEvent.press(screen.getAllByLabelText(/, Kizuna Plus$/)[0]));
    expect(screen.getByText("Este color está disponible con Kizuna Plus.")).toBeTruthy();
    expect(getLook()).toMatchObject({ theme: "dark", color: "indigo" });
    expect(mockCall).not.toHaveBeenCalled();
  });

  it("the timezone is searched without accents and saved", async () => {
    await open();
    await tap("Zona horaria");
    await act(async () => void fireEvent.changeText(screen.getByLabelText("Buscar zona"), "bogotá"));
    await tap("America/Bogota");
    await button("Guardar");
    expect(mockCall).toHaveBeenCalledWith("perfil.setTimezone", "America/Bogota");
  });

  it("signing out sends what Hoy has queued first, and asks before losing it", async () => {
    await open();
    mockQueue = [{}];
    jest.mocked(syncHoy).mockResolvedValue("pending");
    await tap("Cerrar sesión");
    await button("Cerrar sesión");
    expect(syncHoy).toHaveBeenCalledWith("me");
    expect(mockLogout).not.toHaveBeenCalled();
    await button("Salir y descartar");
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it("deleting the account needs the handle typed, then this phone forgets it", async () => {
    await open();
    await tap("Borrar cuenta");
    await button("Borrar mi cuenta");
    expect(mockCall).not.toHaveBeenCalled();
    await act(async () => void fireEvent.changeText(screen.getByLabelText(/^Para confirmar/), "@Ana"));
    await button("Borrar mi cuenta");
    expect(mockCall).toHaveBeenCalledWith("perfil.deleteAccount", "@Ana");
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});

it("Comentarios: a refusal keeps the text, a sent one clears it", async () => {
  await show(<ComentariosScreen />, (c) => c.setQueryData(["", "comentarios"], []));
  expect(screen.getByText("Todavía no enviaste nada.")).toBeTruthy();
  const field = () => screen.getByLabelText("Cuéntanos");
  await act(async () => void fireEvent.changeText(field(), "Falla el mapa"));
  mockCall.mockResolvedValueOnce({ status: "error", message: "Espera un poco." });
  await button("Enviar");
  expect(screen.getByText("Espera un poco.")).toBeTruthy();
  expect(field().props.value).toBe("Falla el mapa");
  mockCall.mockResolvedValueOnce({ status: "ok", message: "¡Gracias! Lo recibimos." });
  await button("Enviar");
  expect(screen.getByText("¡Gracias! Lo recibimos.")).toBeTruthy();
  expect(field().props.value).toBe("");
});

it("Novedades never shows the team-only notes; Eliminar cuenta leads to Ajustes", async () => {
  await show(<><NovedadesScreen /><EliminarCuentaScreen /></>);
  expect(screen.getByText("Actual")).toBeTruthy();
  for (const note of RELEASES.flatMap((r) => r.internal ?? [])) expect(screen.queryByText(note)).toBeNull();
  await button("Abrir Ajustes");
  expect(mockRouter.push).toHaveBeenCalledWith("/perfil/ajustes");
});
