import { describe, expect, it } from "vitest";
import { photoVoteState } from "@/domain/group-photo-votes";

describe("photoVoteState", () => {
  it("zero O votes with one needed does not count and is missing 1", () => {
    expect(
      photoVoteState({ oCount: 0, approvalsNeeded: 1, windowOpen: true, isOwner: false }),
    ).toEqual({ counts: false, missing: 1 });
  });

  it("counts when O votes reach the minimum", () => {
    expect(
      photoVoteState({ oCount: 1, approvalsNeeded: 1, windowOpen: true, isOwner: false }),
    ).toEqual({ counts: true, missing: 0 });
  });

  it("still does not count after the window closes without the minimum", () => {
    expect(
      photoVoteState({ oCount: 0, approvalsNeeded: 1, windowOpen: false, isOwner: true }),
    ).toEqual({ counts: false, missing: 1 });
  });
});
