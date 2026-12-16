import { isShellPathname } from "./shell-pathname";

describe("isShellPathname (mobile mirror of web sw-cache)", () => {
  it("allows exact and dynamic shell paths", () => {
    expect(isShellPathname("/")).toBe(true);
    expect(isShellPathname("/mapa")).toBe(true);
    expect(isShellPathname("/habitos/abc-123")).toBe(true);
    expect(isShellPathname("/habitos/abc-123/editar")).toBe(true);
    expect(isShellPathname("/retos/def-456")).toBe(true);
    expect(isShellPathname("/@pau")).toBe(true);
  });
  it("rejects auth, admin, api, and unknown segments", () => {
    expect(isShellPathname("/login")).toBe(false);
    expect(isShellPathname("/registro")).toBe(false);
    expect(isShellPathname("/auth/native-handoff")).toBe(false);
    expect(isShellPathname("/bienvenida")).toBe(false);
    expect(isShellPathname("/admin")).toBe(false);
    expect(isShellPathname("/api/checkins")).toBe(false);
    expect(isShellPathname("/habitos/abc/desconocido")).toBe(false);
  });
});
