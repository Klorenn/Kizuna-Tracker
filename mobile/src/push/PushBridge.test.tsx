import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import { PushBridge } from "./PushBridge";

jest.mock("./wiring", () => ({ pushRegistrar: {} }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
let mockUserId: string | undefined = "u-a";
jest.mock("../auth/session", () => ({ useSession: () => ({ session: mockUserId ? { user: { id: mockUserId } } : null }) }));

const links = { getLastNotificationResponseAsync: jest.fn(async () => null), addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })) };

describe("PushBridge", () => {
  it("registers this device on mount (never prompting) and watches the token rotation", async () => {
    const stop = jest.fn();
    const registrar = { sync: jest.fn(async () => undefined), watchRotation: jest.fn(() => stop), enable: jest.fn() };
    await render(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    expect(registrar.sync).toHaveBeenCalledTimes(1);
    expect(registrar.watchRotation).toHaveBeenCalledTimes(1);
    expect(registrar.enable).not.toHaveBeenCalled();
  });
  it("stops watching the rotation on unmount", async () => {
    const stop = jest.fn();
    const registrar = { sync: jest.fn(async () => undefined), watchRotation: jest.fn(() => stop) };
    const { unmount } = await render(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    await unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("listens to notification taps for deep links", async () => {
    const registrar = { sync: jest.fn(async () => undefined), watchRotation: jest.fn(() => jest.fn()) };
    await render(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    expect(links.addNotificationResponseReceivedListener).toHaveBeenCalled();
  });
  it("syncs again when the app returns to the foreground (permission granted in the system settings)", async () => {
    let onChange: (s: string) => void = () => undefined;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, cb: (s: string) => void) => { onChange = cb; return { remove: jest.fn() }; }) as never);
    const registrar = { sync: jest.fn(async () => undefined), watchRotation: jest.fn(() => jest.fn()) };
    await render(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    await act(async () => onChange("background"));
    expect(registrar.sync).toHaveBeenCalledTimes(1);
    await act(async () => onChange("active"));
    expect(registrar.sync).toHaveBeenCalledTimes(2);
    expect(registrar.sync).toHaveBeenLastCalledWith({ userId: "u-a", foreground: true });
    spy.mockRestore();
  });
  it("syncs for the signed-in user on mount, and again when the user changes", async () => {
    mockUserId = "u-a";
    jest.spyOn(AppState, "addEventListener").mockImplementation((() => ({ remove: jest.fn() })) as never);
    const registrar = { sync: jest.fn(async () => undefined), watchRotation: jest.fn(() => jest.fn()) };
    const r = await render(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    expect(registrar.sync).toHaveBeenLastCalledWith({ userId: "u-a" });
    mockUserId = "u-b";
    await r.rerender(<PushBridge registrar={registrar as never} linksApi={links as never} />);
    expect(registrar.sync).toHaveBeenLastCalledWith({ userId: "u-b" });
  });
});
