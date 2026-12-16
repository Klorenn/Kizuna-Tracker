import { describe, expect, it } from "vitest";
import { OFFLINE_COPY } from "@/lib/offline-copy";

describe("OFFLINE_COPY", () => {
  it("banner says you can browse screens already opened, and mutations may need the network", () => {
    expect(OFFLINE_COPY.bannerOffline).toMatch(/puedes mirar/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/ya abriste/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/hábitos simples/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/sumas/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/necesitar red|necesita red/i);
  });

  it("needsNetwork is a short tú line", () => {
    expect(OFFLINE_COPY.needsNetwork).toBe("Esto necesita internet.");
  });
});
