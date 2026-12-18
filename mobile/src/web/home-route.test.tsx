import { act, render } from "@testing-library/react-native";
import Home from "../../app/(app)/index";

const mockHoy = jest.fn();
const mockWebScreen = jest.fn();
let mockParams: { path?: string; n?: string } = {};
let mockSnapshot: object | null = null;
const mockNetListeners: Array<(state: { isConnected: boolean | null }) => void> = [];

jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams }));
jest.mock("../hoy/HoyScreen", () => ({ HoyScreen: () => { mockHoy(); return null; } }));
jest.mock("./WebScreen", () => ({ WebScreen: (p: { path: string }) => { mockWebScreen(p.path); return null; } }));
jest.mock("../auth/session", () => ({ useSession: () => ({ session: { user: { id: "user-1" } } }) }));
jest.mock("../hoy/store", () => ({ readSnapshot: () => mockSnapshot }));
jest.mock("@react-native-community/netinfo", () => ({
  addEventListener: (cb: (state: { isConnected: boolean | null }) => void) => {
    mockNetListeners.push(cb);
    return () => {
      const i = mockNetListeners.indexOf(cb);
      if (i >= 0) mockNetListeners.splice(i, 1);
    };
  },
}));

async function setConnected(isConnected: boolean | null) {
  await act(async () => {
    for (const cb of [...mockNetListeners]) cb({ isConnected });
  });
}

describe("home route", () => {
  beforeEach(() => {
    mockHoy.mockClear();
    mockWebScreen.mockClear();
    mockSnapshot = null;
    mockNetListeners.length = 0;
    mockParams = {};
  });

  it("opens the web Hoy when the path is missing or /", async () => {
    await render(<Home />);
    expect(mockWebScreen).toHaveBeenCalledWith("/");
    expect(mockHoy).not.toHaveBeenCalled();

    mockWebScreen.mockClear();
    mockParams = { path: "/" };
    await render(<Home />);
    expect(mockWebScreen).toHaveBeenCalledWith("/");
    expect(mockHoy).not.toHaveBeenCalled();
  });

  it("opens the web for another safe path a push or a deep link asked for", async () => {
    mockParams = { path: "/retos/123?x=1", n: "9" };
    await render(<Home />);
    expect(mockWebScreen).toHaveBeenCalledWith("/retos/123?x=1");
    expect(mockHoy).not.toHaveBeenCalled();
  });

  it("an unsafe path stays on the web Hoy", async () => {
    for (const path of ["https://evil.com", "//evil.com", "/a/../b"]) {
      mockParams = { path };
      mockHoy.mockClear();
      mockWebScreen.mockClear();
      await render(<Home />);
      expect(mockWebScreen).toHaveBeenCalledWith("/");
      expect(mockHoy).not.toHaveBeenCalled();
    }
  });

  it("without a network, and with habits already saved, opens native Hoy", async () => {
    mockSnapshot = { userId: "user-1" };
    await render(<Home />);
    await setConnected(false);
    expect(mockHoy).toHaveBeenCalled();
  });

  it("without a network and with nothing saved, stays on the web Hoy", async () => {
    await render(<Home />);
    await setConnected(false);
    expect(mockHoy).not.toHaveBeenCalled();
    expect(mockWebScreen).toHaveBeenCalledWith("/");
  });
});
