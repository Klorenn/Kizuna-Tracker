import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { localDate } from "@/domain/dates";
import type { HabitInput } from "@/domain/today";
import { HoyScreen } from "./HoyScreen";
import { clearHoy, readOutbox, writeSnapshot } from "./store";
import type { HoySnapshot } from "./types";
import { supabase } from "../lib/supabase";

jest.mock("react-native-mmkv", () => {
  const mem = new Map<string, string>();
  return {
    createMMKV: () => ({
      getString: (k: string) => mem.get(k),
      set: (k: string, v: string) => void mem.set(k, v),
      remove: (k: string) => mem.delete(k),
    }),
  };
});

let mockConnected = false;
const mockReplace = jest.fn();
const mockNetListeners: Array<(state: { isConnected: boolean | null }) => void> = [];
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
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
    mockReplace.mockClear();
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
    await fireEvent.press(screen.getByText("Con foto"));
    expect(mockTakeProofPhoto).toHaveBeenCalled();
    expect(readOutbox(USER)?.ops).toEqual([
      expect.objectContaining({ kind: "photo", habitId: "h-photo", uri: "file:///hoy-photos/gym.jpg", op: "check" }),
    ]);
    expect(supabase).not.toHaveBeenCalled();
    expect(screen.getByText("Con foto")).toBeTruthy();
    expect(screen.getByText("Guardada · se envía sola")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("a queued photo can be undone, and the habit is open again", async () => {
    mockTakeProofPhoto.mockResolvedValue({ uri: "file:///hoy-photos/gym.jpg" });
    writeSnapshot(snap([habit({ id: "h-photo", name: "Con foto", requires_photo: true })]));
    await renderHoy();
    await fireEvent.press(screen.getByText("Con foto"));
    expect(readOutbox(USER)?.ops).toHaveLength(1);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Con foto" }));
    expect(readOutbox(USER)?.ops).toEqual([]);
    expect(screen.queryByText("Guardada · se envía sola")).toBeNull();
    expect(screen.getByText("Foto")).toBeTruthy();
  });

  it("a snapshot from another day is shown as stale and a tap does not queue", async () => {
    writeSnapshot({ ...snap([habit({ id: "h1", name: "Caminar" })]), today: "2026-12-01" });
    await renderHoy();
    expect(screen.getByText("Estos datos son de otro día")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Caminar" }));
    expect(readOutbox(USER)?.ops ?? []).toEqual([]);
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
    await fireEvent.press(screen.getByLabelText("Sumar"));
    expect(screen.getByText("1 de 8 veces")).toBeTruthy();
    expect(readOutbox(USER)?.ops).toEqual([expect.objectContaining({ kind: "quantity", op: "add", habitId: "h3", entryId: ENTRY })]);
  });

  it("without a connection, Amigos, Retos, Resumen and Perfil open the saved web screen", async () => {
    await renderHoy();
    for (const [label, path] of [
      ["Amigos", "/amigos"],
      ["Retos", "/retos"],
      ["Resumen", "/resumen"],
      ["Perfil", "/perfil"],
    ] as const) {
      mockReplace.mockClear();
      await fireEvent.press(screen.getByText(label));
      expect(mockReplace).toHaveBeenCalled();
      expect(decodeURIComponent(String(mockReplace.mock.calls[0][0]))).toContain(path);
    }
  });

  it("with a connection, Amigos opens the web on that path", async () => {
    mockConnected = true;
    await renderHoy();
    await settleNet();
    await fireEvent.press(screen.getByText("Amigos"));
    expect(mockReplace).toHaveBeenCalled();
    expect(decodeURIComponent(String(mockReplace.mock.calls[0][0]))).toContain("/amigos");
    expect(screen.queryByText("Sin señal puedes marcar hábitos, sumar cantidad, marcar pasos y tomar fotos en Hoy.")).toBeNull();
  });
});
