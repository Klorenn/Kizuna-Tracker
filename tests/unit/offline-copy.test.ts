import { describe, expect, it } from "vitest";
import { OFFLINE_COPY } from "@/lib/offline-copy";

describe("OFFLINE_COPY", () => {
  it("banner says simple habits and sums are kept, and other things need the network", () => {
    expect(OFFLINE_COPY.bannerOffline).toMatch(/hábitos simples/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/sumas/i);
    expect(OFFLINE_COPY.bannerOffline).toMatch(/necesita red|muestra lo último/i);
  });

  it("needsNetwork is a short tú line", () => {
    expect(OFFLINE_COPY.needsNetwork).toBe("Esto necesita internet.");
  });
});
