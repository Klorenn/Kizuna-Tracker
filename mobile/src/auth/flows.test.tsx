import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BienvenidaScreen } from "./BienvenidaScreen";
import { landingPath, markSignedUp, ReturnPath } from "./pending";
import { NuevaScreen } from "./recover";
import { RegistroScreen } from "./RegistroScreen";

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockPath = "/bienvenida";
let mockStatus = "signedOut";
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, usePathname: () => mockPath, useLocalSearchParams: () => ({}), useGlobalSearchParams: () => ({}), Redirect: () => null }));
jest.mock("./session", () => ({ useSession: () => ({ state: { status: mockStatus }, session: null }) }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "https://kizuna.app" }) }));
const mockAuth = { setSession: jest.fn(async () => ({ error: null })), getSession: jest.fn(async () => ({ data: { session: {} } })), updateUser: jest.fn(async () => ({ error: null as unknown })) };
jest.mock("../lib/supabase", () => ({ supabase: () => ({ auth: mockAuth, rpc: async () => ({ data: null, error: true }) }) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const tap = (label: string) => act(async () => void fireEvent.press(screen.getByRole("button", { name: label })));

beforeEach(() => jest.clearAllMocks());

it("sign-up: five steps, a taken handle stops it, and the session it answers is opened", async () => {
  const sent: { username?: string; input?: Record<string, unknown> }[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation((async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    const answer = body.input ? { ok: true, value: null, redirect: "/listo", session: { access_token: "a", refresh_token: "r" } } : { ok: true, value: { available: body.username !== "ana" }, redirect: null, session: null };
    return { ok: true, json: async () => answer };
  }) as never);
  await show(<RegistroScreen />);
  await type("Nombre", "Ana");
  await type("Apellido", "Soto");
  await tap("Continuar");
  await type("Día", "5");
  await type("Mes", "3");
  await type("Año", "2015");
  expect(screen.getByText("Debes tener 18 años o más.")).toBeTruthy();
  await type("Año", "1999");
  await tap("Continuar");
  await type("Usuario", "Ana");
  expect(await screen.findByText("@ana ya está en uso. Prueba @ana_1.")).toBeTruthy();
  await tap("Continuar");
  expect(screen.getByText("Paso 3 de 5")).toBeTruthy();
  await type("Usuario", "ana_soto");
  expect(await screen.findByText("@ana_soto está disponible")).toBeTruthy();
  await tap("Continuar");
  await type("Correo", "ana@example.com");
  await tap("Continuar");
  await type("Contraseña", "secreta123");
  await type("Confirmar contraseña", "secreta123");
  await act(async () => void fireEvent.press(screen.getByRole("checkbox")));
  await tap("Crear cuenta");
  expect(sent.at(-1)?.input).toMatchObject({ firstName: "Ana", username: "ana_soto", birthDate: "1999-03-05", acceptTerms: true });
  expect(mockAuth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
});

it("a new password is checked, saved with the session, and opens Hoy", async () => {
  await show(<NuevaScreen />);
  await type("Contraseña nueva", "secreta123");
  await type("Repite la contraseña", "otra12345");
  await tap("Guardar contraseña");
  expect(screen.getByText("Las contraseñas no coinciden.")).toBeTruthy();
  await type("Repite la contraseña", "secreta123");
  await tap("Guardar contraseña");
  expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: "secreta123" });
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/");
});

it("the welcome screen opens both ways in, and the terms over it", async () => {
  await show(<BienvenidaScreen />);
  await tap("Crear cuenta");
  expect(mockRouter.push).toHaveBeenCalledWith("/registro");
  await act(async () => void fireEvent.press(screen.getByText("Términos de uso")));
  expect(screen.getByText(/^Última actualización/)).toBeTruthy();
});

it("an invitation opened signed out survives the sign-up; the screen left on logout does not come back", async () => {
  const at = async (path: string, status: string) => {
    mockPath = path;
    mockStatus = status;
    await screen.rerender(<ReturnPath />);
  };
  mockPath = "/invite/abc123";
  await render(<ReturnPath />);
  await at("/registro", "signedOut");
  markSignedUp();
  expect(landingPath()).toBe("/invite/abc123");
  await at("/invite/abc123", "signedIn");
  expect(landingPath()).toBe("/");
  await at("/perfil/ajustes", "signedIn");
  await at("/perfil/ajustes", "signedOut");
  await at("/bienvenida", "signedOut");
  expect(landingPath()).toBe("/");
  markSignedUp();
  expect(landingPath()).toBe("/listo");
});
