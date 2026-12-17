import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../..");

/** Key visible mutations must call assertOnline so offline never fails in silence. */
const GUARDED = [
  "src/components/HabitRow.tsx",
  "src/components/friends/ReactionBar.tsx",
  "src/components/HabitForm.tsx",
  "src/components/DeleteHabitButton.tsx",
  "src/components/HabitSettings.tsx",
  "src/components/OrderableHabits.tsx",
  "src/components/ChallengeCard.tsx",
  "src/components/ChallengeForm.tsx",
  "src/components/ChallengeItemRow.tsx",
  "src/components/NewGoalSheet.tsx",
  "src/components/GoalCard.tsx",
  "src/components/DebtButton.tsx",
  "src/components/MarkReadButton.tsx",
  "src/components/NotificationDelete.tsx",
  "src/components/map/OutingForm.tsx",
  "src/components/map/CreateTrip.tsx",
  "src/components/groups/create/GroupForm.tsx",
  "src/components/groups/join/InvitePreviewView.tsx",
] as const;

describe("offline mutation guards", () => {
  it("wired components call assertOnline", () => {
    for (const file of GUARDED) {
      const src = readFileSync(join(root, file), "utf8");
      expect(src, file).toContain("assertOnline");
    }
  });

  it("HabitRow queues plain check-in and steps; does not block quantity", () => {
    const src = readFileSync(join(root, "src/components/HabitRow.tsx"), "utf8");
    expect(src).toContain("sendOrKeep");
    expect(src).toContain("offlineQueue.add");
    expect(src).toContain("sendOrKeepItem");
    expect(src).toContain("itemQueue.add");
    const toggleItem = src.slice(src.indexOf("function toggleItem"), src.indexOf("async function sendOrKeepItem"));
    expect(toggleItem).toContain("sendItem");
    expect(toggleItem).not.toContain("assertOnline");
    expect(src).toMatch(/function openSheet[\s\S]*assertOnline/);
    // quantity control has its own queue — no assertOnline around QuantityControl
    const qtyBlock = src.slice(src.indexOf("{quantity ?"), src.indexOf("</QuantityControl>"));
    expect(qtyBlock).not.toContain("assertOnline");
  });

  it("HabitRow: reading/time/watch/cardio mark without opening a sheet", () => {
    const src = readFileSync(join(root, "src/components/HabitRow.tsx"), "utf8");
    const toggle = src.slice(src.indexOf("function toggle()"), src.indexOf("function run()"));
    expect(toggle).not.toMatch(/readingFlow.*openSheet/);
    expect(toggle).not.toMatch(/timeFlow.*openSheet/);
    expect(toggle).not.toMatch(/cardioFlow.*openSheet/);
    expect(toggle).not.toMatch(/watchFlow.*openSheet/);
    expect(src).not.toContain("HabitWatchSheet");
  });

  it("Retos: Aceptar can skip the sheet when a same-name habit is already chosen", () => {
    const card = readFileSync(join(root, "src/components/ChallengeCard.tsx"), "utf8");
    expect(card).toContain("canAcceptDirectly");
    expect(card).toContain("onAcceptClick");
    const item = readFileSync(join(root, "src/components/ChallengeItemRow.tsx"), "utf8");
    expect(item).toContain("directAcceptHabitId");
  });

  it("Hoy shows pendingPhotoCopy next to the sync notice", () => {
    const src = readFileSync(join(root, "src/components/TodayOfflineSection.tsx"), "utf8");
    expect(src).toContain("pendingPhotoCopy");
    expect(src).toContain("photoNotice");
  });

  it("HabitRow captures held.from before settleToggle (offline queue notify must not poison from)", () => {
    const src = readFileSync(join(root, "src/components/HabitRow.tsx"), "utf8");
    const sendItem = src.slice(src.indexOf("function sendItem"), src.indexOf("const close = "));
    const fromAt = sendItem.indexOf("const from = live.current.items");
    const settleAt = sendItem.indexOf("settleToggle(() => sendOrKeepItem");
    expect(fromAt).toBeGreaterThanOrEqual(0);
    expect(settleAt).toBeGreaterThan(fromAt);
    const send = src.slice(src.indexOf("function send(action"), src.indexOf("function toggleItem"));
    const sendFrom = send.indexOf("const from = live.current.done");
    const sendSettle = send.indexOf("settleToggle(() => sendOrKeep");
    expect(sendFrom).toBeGreaterThanOrEqual(0);
    expect(sendSettle).toBeGreaterThan(sendFrom);
  });

  it("logout hygiene clears item queue, photo pending, check-ins and snapshot", () => {
    const src = readFileSync(join(root, "src/lib/push-client.ts"), "utf8");
    expect(src).toMatch(
      /offlineQueue\.clear\(\)[\s\S]*itemQueue\.clear\(\)[\s\S]*photoPendingQueue\.clear\(\)[\s\S]*clearTodaySnapshot\(\)/,
    );
  });

  it("HabitRow marks photo pending offline instead of only toasting needsNetwork", () => {
    const src = readFileSync(join(root, "src/components/HabitRow.tsx"), "utf8");
    expect(src).toContain("photoPendingQueue.add");
    expect(src).toContain("PHOTO_PENDING_STATUS");
    expect(src).toContain("openWorkout");
  });

  it("ReactionBar guards before optimistic react", () => {
    const src = readFileSync(join(root, "src/components/friends/ReactionBar.tsx"), "utf8");
    expect(src).toMatch(/function pick[\s\S]*assertOnline[\s\S]*applyReaction/);
  });
});
