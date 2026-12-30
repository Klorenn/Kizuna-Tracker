import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { ExplorarGruposScreen } from "./ExplorarGruposScreen";
import { GroupChip } from "./GroupChip";
import { GroupFundsSection } from "./GroupFundsSection";
import { GrupoScreen } from "./GrupoScreen";
import { GruposScreen } from "./GruposScreen";
import { InvitacionScreen, VistaGrupoScreen } from "./JoinScreens";
import { NuevoGrupoScreen } from "./NuevoGrupoScreen";
import { board, detail, G1, noFine, noFund, renderSaved, reto, wallItem } from "./testing";
import { wallRows } from "./Wall";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
const mockCall = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({ rpc: async () => ({ data: null, error: { message: "offline" } }) }) }));
jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://db", supabaseAnonKey: "k", apiUrl: "http://api" }) }));
jest.mock("../api/actions", () => ({
  ...jest.requireActual("../api/actions"),
  actions: new Proxy({}, { get: (_t, group: string) => new Proxy({}, { get: (_g, fn: string) => (...args: unknown[]) => mockCall(`${group}.${fn}`, ...args) }) }),
}));

const options = { candidates: [{ id: "h9", name: "Correr", visibility: "friends", requires_photo: true, log_type: "none", archived_at: null }], linkedIds: [], canCreate: true };
const group = (extra: object = {}, wall = [wallItem(1)]): [readonly unknown[], unknown][] => [
  [["viewer"], { timezone: "UTC" }],
  [["grupo", G1, "detalle"], { ...detail, ...extra }],
  [["grupo", G1, "tablero"], board],
  [["grupo", G1, "semanas"], [{ weekStart: "2026-12-14", targetPerWeek: 3, requiresPhoto: true, membersCounted: 2, membersComplied: 1, myComplied: true, retos: [] }]],
  [["grupo", G1, "multa"], noFine],
  [["grupo", G1, "fondo"], noFund],
  [["grupo", G1, "rechazadas"], []],
  [["grupo", G1, "muro"], { pages: [{ items: wall, next: null, urls: { "u2/c1.jpg": "http://db/c1" } }], pageParams: [null] }],
];
const press = async (what: string | RegExp) => fireEvent.press(await screen.findByLabelText(what));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: G1 };
  mockCall.mockResolvedValue({ ok: true, data: { id: "g2" } });
});

it("shared pieces: the chip names its group; the funds open theirs and a failed read is never $0", async () => {
  await renderSaved(<><GroupChip name="Los fuertes" color="salvia" /><GroupFundsSection data={{ owed: [{ groupId: G1, groupName: "Los fuertes", pending: 2000 }], administered: [] }} /></>);
  expect(screen.getByLabelText("Grupo Los fuertes")).toBeTruthy();
  await press("Le debes $2.000 al fondo de Los fuertes");
  expect(mockRouter.push).toHaveBeenCalledWith("/grupos/11111111-1111-4111-8111-111111111111?seccion=fondo");
  await screen.unmount();
  await renderSaved(<GroupFundsSection data={null} />);
  expect(screen.getByText("Reintentar")).toBeTruthy();
  expect(screen.queryByText(/\$/)).toBeNull();
});

it("Grupos: a pasted link opens its invitation, a wrong one says so", async () => {
  await renderSaved(<GruposScreen />, [[["grupos"], []]]);
  expect(await screen.findByText(/Todavía no estás en ningún grupo/)).toBeTruthy();
  await press("Tengo un enlace");
  const input = await screen.findByLabelText("Enlace o código de invitación");
  await fireEvent.changeText(input, "hola");
  await press("Continuar");
  expect(await screen.findByText(/Ese enlace no parece de un grupo/)).toBeTruthy();
  await fireEvent.changeText(input, "mira https://kizuna.app/g/K7QM4PXD.");
  await press("Continuar");
  expect(mockRouter.push).toHaveBeenCalledWith("/g/K7QM4PXD");
});

it("Nuevo grupo: nothing is sent until it is valid; then it opens the new group", async () => {
  await renderSaved(<NuevoGrupoScreen />, [[["grupos-habitos"], options]]);
  await press("Crear grupo");
  expect(await screen.findByText("Escribe el reto del grupo.")).toBeTruthy();
  expect(mockCall).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Nombre del grupo"), " Los fuertes ");
  await fireEvent.changeText(screen.getByLabelText("Reto"), "Ir al gym");
  await press("Crear grupo");
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/grupos/g2"));
  expect(mockCall).toHaveBeenCalledWith("grupos.create", expect.objectContaining({ name: "Los fuertes", visibility: "private", habit: { kind: "create" } }));
});

const preview = { id: G1, name: "Los fuertes", icon: "barbell", color: "salvia", description: null, retos: [reto], memberCount: 3, full: false };

it("Explorar: a card opens the preview; joining sends the chosen habit", async () => {
  mockParams = {};
  await renderSaved(<ExplorarGruposScreen />, [[["grupos-publicos", null], { pages: [{ groups: [preview], hasMore: false }], pageParams: [null] }]]);
  await press(/^Los fuertes, Ir al gym/);
  expect(mockRouter.push).toHaveBeenCalledWith("/grupos/11111111-1111-4111-8111-111111111111/vista");
  await screen.unmount();

  mockParams = { id: G1 };
  await renderSaved(<VistaGrupoScreen />, [[["grupo-publico", G1], { member: false, preview }], [["grupos-habitos"], options]]);
  await press("Usar uno de mis hábitos");
  await press("Unirme");
  expect(await screen.findByText("Elige uno de tus hábitos.")).toBeTruthy();
  expect(mockCall).not.toHaveBeenCalled();
  await press("Correr");
  await press("Unirme");
  await waitFor(() => expect(mockCall).toHaveBeenCalledWith("grupos.joinPublic", G1, [{ retoId: "r1", habit: { kind: "habit", habitId: "h9" } }]));
  expect(mockRouter.replace).toHaveBeenCalledWith("/grupos/g2");
});

it("Invitación: shows the fine and lands on the fund after joining; someone already inside is told so", async () => {
  mockParams = { code: "K7QM4PXD" };
  const invite = { kind: "found", preview: { ...preview, commitment: detail.commitment }, memberGroupId: null, fine: { amount: 2000, purpose: "Asado" } };
  const saved: [readonly unknown[], unknown][] = [[["grupo-invitacion", "K7QM4PXD"], invite], [["grupos-habitos"], options]];
  await renderSaved(<InvitacionScreen />, saved);
  expect(await screen.findByText("La multa solo aplica si la aceptas.")).toBeTruthy();
  mockCall.mockResolvedValueOnce({ ok: false, error: "Ya eres parte de este grupo." });
  await press("Unirme");
  expect(await screen.findByLabelText("Ver el grupo")).toBeTruthy();
  await screen.unmount();
  await renderSaved(<InvitacionScreen />, saved);
  await press("Unirme");
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/grupos/g2?seccion=fondo&unido=1"));
});

describe("Grupo", () => {
  it("the board orders by progress and an admin makes someone else admin", async () => {
    await renderSaved(<GrupoScreen />, group());
    expect(await screen.findByText("Los fuertes")).toBeTruthy();
    expect(screen.getByLabelText(/14 dic al 20 dic, cumplieron 1 de 2, cumpliste/)).toBeTruthy();
    await press("Miembros");
    await press("Opciones de Ana");
    await press("Hacer administrador");
    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("grupos.setAdmin", G1, "u2", true));
  });
  it("?seccion=muro opens the wall and an O is sent for someone else's photo", async () => {
    mockParams = { id: G1, seccion: "muro" };
    await renderSaved(<GrupoScreen />, group());
    expect(await screen.findByText("Faltan 1 aprobación")).toBeTruthy();
    await press("O, aprobar foto de Ana");
    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("grupos.votePhoto", G1, "c1", "o"));
  });
  it("my own photo and one older than 24 hours have no buttons, only the counts", async () => {
    mockParams = { id: G1, seccion: "muro" };
    await renderSaved(<GrupoScreen />, group({}, [wallItem(1, { userId: "u1" }), wallItem(2, { createdAt: "2026-01-01T00:00:00Z" })]));
    expect(await screen.findAllByText("O 1 · X 0")).toHaveLength(2);
    expect(screen.queryByLabelText(/aprobar foto/)).toBeNull();
  });
  it("?seccion=fondo opens the fund for an admin, who proposes a fine; the wrong amount is not sent", async () => {
    mockParams = { id: G1, seccion: "fondo" };
    await renderSaved(<GrupoScreen />, group());
    await press("Proponer multa");
    await press("Proponer");
    expect(await screen.findByText(/El monto debe estar entre/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Monto por semana incumplida (CLP)"), "2.500");
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es el fondo?"), "Asado");
    await press("Proponer");
    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("multas.propose", G1, 2500, "Asado"));
  });
  it("a member without any fine lands on the board, without the Fondo section", async () => {
    mockParams = { id: G1, seccion: "fondo" };
    await renderSaved(<GrupoScreen />, group({ role: "member" }));
    expect(await screen.findByLabelText("Tablero")).toBeTruthy();
    expect(screen.queryByLabelText("Fondo")).toBeNull();
    expect(screen.queryByText("Administración")).toBeNull();
  });
  it("a group that is not theirs is the 404", async () => {
    await renderSaved(<GrupoScreen />, [[["grupo", G1, "detalle"], null]]);
    expect(await screen.findByText("Esta página no existe")).toBeTruthy();
  });
});

it("the wall joins its pages: one label per day, a repeated check-in once, one card per day", () => {
  const rows = wallRows([{ items: [wallItem(1), wallItem(2)], next: null, urls: { "u2/c1.jpg": "a" } }, { items: [wallItem(2), wallItem(3, { localDate: "2026-12-19" })], next: null, urls: { "u2/c3.jpg": "b" } }], "2026-12-20");
  expect(rows.map((r) => ("day" in r ? r.day : [r.item.checkinId, r.url, r.first, r.last]))).toEqual(["Hoy", ["c1", "a", true, false], ["c2", undefined, false, true], "Ayer", ["c3", "b", true, true]]);
});
