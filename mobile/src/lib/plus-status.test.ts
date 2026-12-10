import { applyPremiumResult, formatLocalDay, giftCopy, loadPremiumState, parseTimestamp, premiumState } from "./plus-status";

const NOW = Date.parse("2026-12-09T12:00:00Z");
const play = { plan: "monthly", status: "active", expires_at: "2027-01-09T12:00:00Z" };

describe("premiumState (same rule as the web's plusAccess)", () => {
  it("no entitlement and no gift: no Plus, purchase offered", () => {
    expect(premiumState(null, [], NOW)).toEqual({ plus: false, source: null, playActive: false, playExpiresAt: null, gift: null, canPurchase: true });
  });

  it("active Play subscription: Plus from play, no purchase", () => {
    expect(premiumState(play, [], NOW)).toMatchObject({ plus: true, source: "play", playActive: true, playExpiresAt: play.expires_at, gift: null, canPurchase: false });
  });

  it("forever gift (expires_at null) gives Plus without Play and blocks a purchase", () => {
    expect(premiumState(null, [{ expires_at: null, revoked_at: null }], NOW)).toMatchObject({
      plus: true,
      source: "gift",
      playActive: false,
      gift: { forever: true, expiresAt: null },
      canPurchase: false,
    });
  });

  it("timed gift still running gives Plus until its end", () => {
    expect(premiumState(null, [{ expires_at: "2027-03-09T15:00:00Z", revoked_at: null }], NOW)).toMatchObject({
      plus: true,
      source: "gift",
      gift: { forever: false, expiresAt: "2027-03-09T15:00:00Z" },
      canPurchase: false,
    });
  });

  it("expired or revoked gifts are ignored", () => {
    const s = premiumState(null, [{ expires_at: "2026-01-01T00:00:00Z", revoked_at: null }, { expires_at: null, revoked_at: "2026-11-01T00:00:00Z" }], NOW);
    expect(s).toMatchObject({ plus: false, gift: null, canPurchase: true });
  });

  it("gift plus an existing Play sub: shows the gift but still knows about Play (to manage it)", () => {
    expect(premiumState(play, [{ expires_at: null, revoked_at: null }], NOW)).toMatchObject({ plus: true, source: "gift", playActive: true, playExpiresAt: play.expires_at, canPurchase: false });
  });

  it("a cancelled-but-unexpired Play entitlement still counts (canceling)", () => {
    expect(premiumState({ ...play, status: "canceling" }, [], NOW)).toMatchObject({ plus: true, source: "play" });
  });
});

describe("giftCopy", () => {
  it("forever gift", () => {
    expect(giftCopy({ forever: true, expiresAt: null })).toEqual({ title: "Tienes Plus de regalo", detail: "Sin vencimiento" });
  });
  it("timed gift uses the UTC day, Spanish short month", () => {
    expect(giftCopy({ forever: false, expiresAt: "2027-03-09T15:00:00Z" })).toEqual({ title: "Tienes Plus de regalo", detail: "hasta el 9 mar 2027" });
  });
});

describe("loadPremiumState", () => {
  function client(results: { entitlement: unknown; grants: unknown; entError?: unknown; grantError?: unknown }) {
    const calls: string[] = [];
    const from = (table: string) => {
      calls.push(table);
      if (table === "subscription_entitlements") {
        return { select: () => ({ maybeSingle: async () => ({ data: results.entitlement, error: results.entError ?? null }) }) };
      }
      return { select: () => ({ is: async () => ({ data: results.grants, error: results.grantError ?? null }) }) };
    };
    return { from, calls };
  }

  it("reads the user's own entitlement and unrevoked grants (RLS) and applies the rule", async () => {
    const c = client({ entitlement: null, grants: [{ expires_at: null, revoked_at: null }] });
    const r = await loadPremiumState(c as never, NOW);
    expect(c.calls.sort()).toEqual(["plus_grants", "subscription_entitlements"]);
    expect(r.error).toBe(false);
    expect(r.state).toMatchObject({ plus: true, source: "gift", canPurchase: false });
  });

  it("normalises Postgres timestamps before the shared rule parses them", async () => {
    const c = client({ entitlement: { ...play, expires_at: "2027-01-09 12:00:00.654321+00" }, grants: [{ expires_at: "2027-03-09 20:00:00.123456+00", revoked_at: null }] });
    const r = await loadPremiumState(c as never, NOW);
    expect(r.state).toMatchObject({ playActive: true, playExpiresAt: "2027-01-09T12:00:00.654Z", gift: { forever: false, expiresAt: "2027-03-09T20:00:00.123Z" } });
  });

  it("flags an error when the grants read fails (and does not invent a gift)", async () => {
    const c = client({ entitlement: play, grants: null, grantError: { message: "boom" } });
    const r = await loadPremiumState(c as never, NOW);
    expect(r.error).toBe(true);
    expect(r.state).toMatchObject({ plus: true, source: "play", gift: null });
  });
});

describe("parseTimestamp (Postgres timestamptz text, Hermes-safe)", () => {
  it("trims microseconds, uses T and a full offset", () => {
    expect(parseTimestamp("2027-03-09 20:00:00.123456+00")).toBe(Date.parse("2027-03-09T20:00:00.123Z"));
  });
  it("handles ISO with Z, short offsets with minutes, and no fraction", () => {
    expect(parseTimestamp("2027-03-09T20:00:00Z")).toBe(Date.parse("2027-03-09T20:00:00Z"));
    expect(parseTimestamp("2027-03-09 20:00:00+0530")).toBe(Date.parse("2027-03-09T14:30:00Z"));
    expect(parseTimestamp("2027-03-09T20:00:00.5-03:00")).toBe(Date.parse("2027-03-09T23:00:00.500Z"));
  });
  it("returns NaN for garbage", () => {
    expect(parseTimestamp("nope")).toBeNaN();
  });
});

describe("formatLocalDay", () => {
  it("uses the device's local calendar day with a Spanish short month", () => {
    const d = new Date(Date.parse("2027-03-09T12:00:00Z"));
    const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    expect(formatLocalDay("2027-03-09 12:00:00.123456+00")).toBe(`${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`);
  });
  it("gift copy and Play copy share the same local day", () => {
    const iso = "2027-03-09 12:00:00.5+00";
    expect(giftCopy({ forever: false, expiresAt: iso }).detail).toBe(`hasta el ${formatLocalDay(iso)}`);
  });
  it("returns null when unparseable", () => {
    expect(formatLocalDay("nope")).toBeNull();
  });
});

describe("applyPremiumResult (fail safe)", () => {
  const ok = premiumState(null, [{ expires_at: null, revoked_at: null }], NOW);
  const fresh = premiumState(null, [], NOW);

  it("takes the fresh state when the read succeeded", () => {
    expect(applyPremiumResult(ok, { state: fresh, error: false })).toEqual({ state: fresh, failed: false });
  });
  it("keeps the previous state when the read failed", () => {
    expect(applyPremiumResult(ok, { state: fresh, error: true })).toEqual({ state: ok, failed: true });
  });
  it("with no previous state, a failed read never offers a purchase", () => {
    const r = applyPremiumResult(null, { state: fresh, error: true });
    expect(r.failed).toBe(true);
    expect(r.state).toMatchObject({ plus: false, canPurchase: false, gift: null });
  });
  it("a thrown read (no result) is a failure too", () => {
    expect(applyPremiumResult(null, null)).toMatchObject({ failed: true, state: { canPurchase: false } });
  });
});
