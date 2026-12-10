import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  accountStateTone,
  dayTick,
  entitlementTone,
  feedbackStatusTone,
  formatDay,
  giftEnd,
  initialOf,
  isActiveGift,
  percentOf,
  planLabel,
  relativeTime,
} from "@/lib/admin/view";

const NOW = Date.parse("2026-12-09T12:00:00.000Z");

describe("relativeTime", () => {
  it("says ahora for under a minute", () => expect(relativeTime("2026-12-09T11:59:30.000Z", NOW)).toBe("ahora"));
  it("uses minutes and hours", () => {
    expect(relativeTime("2026-12-09T11:55:00.000Z", NOW)).toBe("hace 5 min");
    expect(relativeTime("2026-12-09T09:00:00.000Z", NOW)).toBe("hace 3 h");
  });
  it("uses ayer and days within a week", () => {
    expect(relativeTime("2026-12-08T10:00:00.000Z", NOW)).toBe("ayer");
    expect(relativeTime("2026-12-05T12:00:00.000Z", NOW)).toBe("hace 4 días");
  });
  it("falls back to the date after a week", () => expect(relativeTime("2026-11-20T12:00:00.000Z", NOW)).toBe("20 nov 2026"));
  it("returns a dash for missing or bad input", () => {
    expect(relativeTime(null, NOW)).toBe("—");
    expect(relativeTime("nope", NOW)).toBe("—");
  });
  it("treats future timestamps as ahora", () => expect(relativeTime("2026-12-09T12:00:20.000Z", NOW)).toBe("ahora"));
});

describe("formatDay", () => {
  it("formats in UTC", () => expect(formatDay("2026-01-03T23:30:00.000Z")).toBe("3 ene 2026"));
  it("accepts a plain date", () => expect(formatDay("2026-12-09")).toBe("9 dic 2026"));
  it("dashes nothing", () => expect(formatDay(undefined)).toBe("—"));
});

describe("dayTick", () => {
  it("returns day of month and weekday initial", () => {
    expect(dayTick("2026-12-09")).toEqual({ day: "9", weekday: "X", long: "miércoles 9 dic" });
    expect(dayTick("2026-12-13")).toEqual({ day: "13", weekday: "D", long: "domingo 13 dic" });
  });
  it("survives garbage", () => expect(dayTick("x")).toEqual({ day: "?", weekday: "", long: "x" }));
});

describe("initialOf", () => {
  it("prefers the first letter of the name", () => expect(initialOf("ana", "Ana Pérez")).toBe("A"));
  it("falls back to the username", () => expect(initialOf("pau", "")).toBe("P"));
  it("handles nothing", () => expect(initialOf(null, null)).toBe("?"));
  it("keeps accented letters", () => expect(initialOf(null, "  élia")).toBe("É"));
});

describe("percentOf", () => {
  it("rounds", () => expect(percentOf(1, 3)).toBe(33));
  it("is zero with no total", () => expect(percentOf(5, 0)).toBe(0));
});

describe("tones", () => {
  it("maps account states", () => {
    expect(accountStateTone("activa")).toBe("accent");
    expect(accountStateTone("suspendida")).toBe("danger");
    expect(accountStateTone("eliminada")).toBe("neutral");
  });
  it("maps entitlement statuses, unknown is neutral", () => {
    expect(entitlementTone("active")).toBe("accent");
    expect(entitlementTone("grace_period")).toBe("outline");
    expect(entitlementTone("revoked")).toBe("neutral");
    expect(entitlementTone("weird")).toBe("neutral");
  });
  it("maps feedback statuses", () => {
    expect(feedbackStatusTone("nuevo")).toBe("accent");
    expect(feedbackStatusTone("visto")).toBe("outline");
    expect(feedbackStatusTone("hecho")).toBe("neutral");
  });
});

describe("planLabel", () => {
  it("translates known Play plans", () => {
    expect(planLabel("monthly")).toBe("Mensual");
    expect(planLabel("annual")).toBe("Anual");
  });
  it("keeps unknown values as they are", () => {
    expect(planLabel("weekly")).toBe("weekly");
  });
});

import { avatarMap, greetingFor, longDay } from "@/lib/admin/view";

describe("avatarMap", () => {
  const prev = process.env.NEXT_PUBLIC_SUPABASE_URL;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  });
  afterAll(() => {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prev;
  });
  const row = (o: Partial<{ id: string; avatar_path: string | null; avatar_updated_at: string | null; avatar_preset: number | null }>) => ({
    id: "a",
    avatar_path: null,
    avatar_updated_at: null,
    avatar_preset: null,
    ...o,
  });
  it("maps ids with a photo to the public avatar URL", () => {
    const m = avatarMap([row({ avatar_path: "a/1.jpg" })]);
    expect(m.get("a")).toEqual({ src: "http://127.0.0.1:54321/storage/v1/object/public/avatars/a/1.jpg", preset: null });
  });
  it("keeps the picked preset when there is no photo", () => {
    expect(avatarMap([row({ avatar_preset: 3 })]).get("a")).toEqual({ src: null, preset: 3 });
  });
  it("drops an out-of-range preset", () => {
    expect(avatarMap([row({ avatar_preset: 9999 })]).size).toBe(0);
    expect(avatarMap([row({ avatar_preset: -1 })]).size).toBe(0);
  });
  it("skips rows with neither and tolerates null input", () => {
    expect(avatarMap([row({})]).size).toBe(0);
    expect(avatarMap(null).size).toBe(0);
  });
});

describe("greetingFor", () => {
  it("uses the first name", () => expect(greetingFor("Pau Koh", "pau")).toBe("Hola, Pau"));
  it("falls back to the username, then nothing", () => {
    expect(greetingFor("", "pau")).toBe("Hola, pau");
    expect(greetingFor(null, null)).toBe("Hola");
  });
});

describe("longDay", () => {
  it("writes weekday, day and month in Spanish (UTC)", () => expect(longDay(Date.UTC(2026, 11, 9, 12))).toBe("miércoles 9 de diciembre"));
});

describe("gift helpers", () => {
  it("shows a friendly end date", () => expect(giftEnd("2027-03-09T20:00:00.000Z")).toBe("hasta el 9 mar 2027"));
  it("says Sin vencimiento for a forever gift", () => expect(giftEnd(null)).toBe("Sin vencimiento"));
  it("treats unrevoked forever and future gifts as active", () => {
    expect(isActiveGift({ expires_at: null, revoked_at: null }, NOW)).toBe(true);
    expect(isActiveGift({ expires_at: "2027-01-01T00:00:00.000Z", revoked_at: null }, NOW)).toBe(true);
    expect(isActiveGift({ expires_at: "2026-12-01T00:00:00.000Z", revoked_at: null }, NOW)).toBe(false);
    expect(isActiveGift({ expires_at: null, revoked_at: "2026-12-01T00:00:00.000Z" }, NOW)).toBe(false);
  });
});
