import { QueryClient } from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import { ActionError } from "../api/actions";
import { clearHoy, readRefusals } from "../hoy/store";
import { clearSettings, flushSettings, settingsWaiting, submitSetting, subscribeSettings, withSettings } from "./settings";

const mockCall = jest.fn();
let mockId = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `id-${(mockId += 1)}` }));
jest.mock("../api/actions", () => {
  const { ActionError: Real } = jest.requireActual("../api/actions");
  const group = (g: string) => new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => mockCall(`${g}.${fn}`, ...args) });
  return { ActionError: Real, actions: new Proxy({}, { get: (_t, g: string) => group(g) }) };
});
const mockProfile = { first_name: "Ana", last_name: "Soto", reminder_time: "20:30:00" };
jest.mock("../lib/supabase", () => ({ supabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: mockProfile, error: null }) }) }) }) }) }));

const U = "u1";
let client: QueryClient;
const net = (on: boolean) => jest.spyOn(NetInfo, "fetch").mockResolvedValue({ isConnected: on, isInternetReachable: on } as never);
const ajustes = { profile: { firstName: "Ana", reminderTime: "20:30:00" }, notify: { streakRisk: true, weeklySummary: true, reminder: true, social: true }, discoverable: true };
const perfil = { profile: { heightCm: 170 }, body: [{ id: "w1", date: "2026-12-10", kg: 70 }] };

beforeEach(() => {
  jest.clearAllMocks();
  clearSettings();
  clearHoy();
  client = new QueryClient();
  client.setQueryData([U, "ajustes"], ajustes);
  client.setQueryData([U, "perfil"], perfil);
  mockCall.mockResolvedValue({ ok: true });
});
afterEach(() => client.clear());

it("offline: the screens show it at once, only the last value waits, and it goes later", async () => {
  net(false);
  await submitSetting(client, U, { kind: "notify", pref: "social", value: false });
  await submitSetting(client, U, { kind: "notify", pref: "social", value: true });
  expect(await submitSetting(client, U, { kind: "notify", pref: "social", value: false })).toEqual({ ok: true, queued: true });
  await submitSetting(client, U, { kind: "weight", date: "2026-12-18", kg: 69.5 });
  expect(client.getQueryData([U, "ajustes"])).toMatchObject({ notify: { social: false, reminder: true } });
  expect(client.getQueryData([U, "perfil"])).toMatchObject({ body: [{ date: "2026-12-18", kg: 69.5 }, { id: "w1" }] });
  // a read that lands before the send does not bring the old value back
  expect(withSettings(U, ["ajustes"], ajustes).notify.social).toBe(false);
  expect(mockCall).not.toHaveBeenCalled();
  expect(settingsWaiting(U)).toBe(2);
  expect(await flushSettings(U)).toBe(true);
  expect(mockCall.mock.calls).toEqual([["perfil.setNotifyPref", "social", false], ["cuerpo.logBodyWeight", { kg: 69.5, date: "2026-12-18" }]]);
});

it("name and hour never overwrite each other with an old copy", async () => {
  net(true);
  expect(await submitSetting(client, U, { kind: "reminder", time: "07:15" })).toEqual({ ok: true, queued: false });
  expect(mockCall).toHaveBeenCalledWith("perfil.updateSettings", { firstName: "Ana", lastName: "Soto", reminderTime: "07:15" });
  await submitSetting(client, U, { kind: "name", firstName: "Eva", lastName: "Rojas" });
  expect(mockCall).toHaveBeenLastCalledWith("perfil.updateSettings", { firstName: "Eva", lastName: "Rojas", reminderTime: "20:30" });
});

it("a refusal is answered to the open form; later it leaves a notice", async () => {
  net(true);
  mockCall.mockResolvedValue({ ok: false, error: "La hora no es válida." });
  expect(await submitSetting(client, U, { kind: "height", cm: 180 })).toEqual({ ok: false, error: "La hora no es válida." });
  expect(readRefusals(U)).toEqual([]);
  expect(client.getQueryData([U, "perfil"])).toEqual(perfil);
  net(false);
  await submitSetting(client, U, { kind: "height", cm: 181 });
  await flushSettings(U);
  expect(readRefusals(U)).toMatchObject([{ name: "Tu altura" }]);
  expect(settingsWaiting(U)).toBe(0);
});

it("sent by the open app before the network check ends: the form still hears how it went", async () => {
  jest.spyOn(NetInfo, "fetch").mockImplementation(() => new Promise((r) => setTimeout(() => r({ isConnected: true, isInternetReachable: true } as never), 30)));
  const stop = subscribeSettings(() => void flushSettings(U));
  try {
    expect(await submitSetting(client, U, { kind: "height", cm: 180 })).toEqual({ ok: true, queued: false });
    mockCall.mockResolvedValue({ ok: false, error: "No." });
    expect(await submitSetting(client, U, { kind: "height", cm: 181 })).toEqual({ ok: false, error: "No." });
    expect(readRefusals(U)).toEqual([]);
  } finally {
    stop();
  }
});

it("server trouble with one does not hold the others; no network stops the pass", async () => {
  net(false);
  await submitSetting(client, U, { kind: "discoverable", value: false });
  await submitSetting(client, U, { kind: "avatar", preset: 3 });
  mockCall.mockRejectedValueOnce(new ActionError("server", "x"));
  expect(await flushSettings(U)).toBe(false);
  expect(settingsWaiting(U)).toBe(1);
  mockCall.mockRejectedValue(new ActionError("offline", "x"));
  await flushSettings(U);
  expect(settingsWaiting(U)).toBe(1);
});

it("a weight that never left the phone is deleted without asking the server", async () => {
  net(false);
  await submitSetting(client, U, { kind: "weight", date: "2026-12-18", kg: 69.5 });
  await submitSetting(client, U, { kind: "weight-delete", date: "2026-12-18", id: "queued:2026-12-18" });
  expect(settingsWaiting(U)).toBe(0);
  expect(client.getQueryData([U, "perfil"])).toMatchObject({ body: [{ id: "w1" }] });
});
