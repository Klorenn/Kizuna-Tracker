import { describe, expect, it } from "vitest";
import { chipsFromMyGroupsRows } from "@/domain/my-groups-chips";

const row = (o: Record<string, unknown>) => ({ id: "g1", name: "Corremos", color: "cielo", archived: false, my_habit_id: "h1", ...o });

describe("chipsFromMyGroupsRows", () => {
  it("maps live groups with a linked habit to habit id -> name and color", () => {
    expect([...chipsFromMyGroupsRows([row({})]).entries()]).toEqual([["h1", { name: "Corremos", color: "cielo" }]]);
  });
  it("maps every my_habit_ids entry to the group chip", () => {
    const chips = chipsFromMyGroupsRows([row({ my_habit_ids: ["h1", "h2"] })]);
    expect([...chips.entries()]).toEqual([
      ["h1", { name: "Corremos", color: "cielo" }],
      ["h2", { name: "Corremos", color: "cielo" }],
    ]);
  });
  it("falls back to my_habit_id when my_habit_ids is absent", () => {
    expect([...chipsFromMyGroupsRows([row({ my_habit_id: "h9" })]).keys()]).toEqual(["h9"]);
  });
  it("skips archived groups and groups without a linked habit", () => {
    const rows = [row({ archived: true }), row({ id: "g2", my_habit_id: null }), row({ id: "g3", my_habit_id: "h3", name: "Lectura" })];
    expect([...chipsFromMyGroupsRows(rows).keys()]).toEqual(["h3"]);
  });
  it("skips a live group whose my_habit_ids is empty", () => {
    expect(chipsFromMyGroupsRows([row({ my_habit_ids: [], my_habit_id: "h1" })]).size).toBe(0);
  });
  it("is empty for anything that is not a list of rows", () => {
    expect(chipsFromMyGroupsRows(null).size).toBe(0);
    expect(chipsFromMyGroupsRows({}).size).toBe(0);
    expect(chipsFromMyGroupsRows([null, 3, { name: 1 }]).size).toBe(0);
  });
});
