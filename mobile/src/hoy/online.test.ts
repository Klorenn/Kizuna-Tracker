import { hoyLink } from "./online";

describe("hoyLink", () => {
  it("is offline when the phone is disconnected or the link cannot reach the internet", () => {
    expect(hoyLink({ isConnected: false, isInternetReachable: true })).toBe(false);
    expect(hoyLink({ isConnected: true, isInternetReachable: false })).toBe(false);
  });

  it("is online when connected, even if reachability is still unknown", () => {
    expect(hoyLink({ isConnected: true, isInternetReachable: null })).toBe(true);
    expect(hoyLink({ isConnected: true })).toBe(true);
  });

  it("stays unknown until NetInfo reports a connection", () => {
    expect(hoyLink({ isConnected: null, isInternetReachable: null })).toBeNull();
  });
});
