import { describe, expect, it } from "vitest";
import { cantidadDayDone, memberAlDia } from "@/domain/group-retos";
import { validateReto } from "@/domain/groups";

describe("validateReto", () => {
  it("accepts 1 flexión por día", () => {
    const r = validateReto({
      kind: "cantidad",
      name: "Flexiones",
      icon: "target",
      quantity: { unit: "times", label: null, target: 1, step: 1, display: "base", glassMl: 250 },
    });
    expect(r.ok).toBe(true);
  });
  it("refuses a cantidad reto with a photo", () => {
    const r = validateReto({
      kind: "cantidad",
      name: "Flexiones",
      icon: "target",
      quantity: { unit: "times", label: null, target: 1, step: 1, display: "base", glassMl: 250 },
      requiresPhoto: true,
    } as never);
    expect(r.ok).toBe(false);
  });
});

describe("memberAlDia", () => {
  it("skips an unlinked reto and needs every linked reto", () => {
    expect(
      memberAlDia([
        { kind: "marca", done: 3, target: 3, linked: true },
        { kind: "cantidad", done: 0, target: 1, linked: false },
      ]),
    ).toBe(true);
    expect(cantidadDayDone(1, 1)).toBe(true);
    expect(cantidadDayDone(0, 1)).toBe(false);
  });
  it("is al día only when every linked reto has reached its target", () => {
    expect(
      memberAlDia([
        { kind: "marca", done: 2, target: 3, linked: true },
        { kind: "cantidad", done: 1, target: 1, linked: true },
      ]),
    ).toBe(false);
    expect(
      memberAlDia([
        { kind: "marca", done: 3, target: 3, linked: true },
        { kind: "cantidad", done: 1, target: 1, linked: true },
      ]),
    ).toBe(true);
    expect(memberAlDia([{ kind: "cantidad", done: 0, target: 1, linked: true }])).toBe(false);
    expect(cantidadDayDone(2, 1)).toBe(true);
  });
});
