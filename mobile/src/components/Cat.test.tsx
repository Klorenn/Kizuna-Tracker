import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, processColor } from "react-native";
import { Cat } from "./Cat";

const image = () => screen.getByTestId("cat-image", { includeHiddenElements: true }).props;

describe("Cat", () => {
  it("draws the asked cat in the accent, inside the asked square", async () => {
    await render(<Cat accent="#b93f78" size={96} />);
    expect(image().tintColor).toBe(processColor("#b93f78"));
    expect(image().style).toEqual(expect.objectContaining({ width: 96, height: 96 }));
    const lift = image().source;
    await render(<Cat accent="#b93f78" size={96} asset="sleep" />);
    expect(image().source).not.toEqual(lift);
  });
  it("rests on one frame when small, or when the phone asks for less motion", async () => {
    await render(<Cat accent="#000000" size={96} />);
    const moving = image().source;
    await render(<Cat accent="#000000" size={56} />);
    const still = image().source;
    expect(still).not.toEqual(moving);
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    await render(<Cat accent="#000000" size={96} />);
    expect(image().source).toEqual(still);
  });
});
