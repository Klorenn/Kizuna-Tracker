import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

/**
 * The owner's cats, drawn with the accent. The files carry the drawing in their alpha (scripts/bake-cats.py turns the web's
 * luminance masks into it), so a plain tint keeps the eyes and the lines.
 */
const CATS = {
  lift: { play: require("../../assets/brand/cat-lift.webp"), still: require("../../assets/brand/cat-lift-still.webp") },
  sleep: { play: require("../../assets/brand/cat-sleep.webp"), still: require("../../assets/brand/cat-sleep-still.webp") },
  jump: { play: require("../../assets/brand/cat-jump.webp"), still: require("../../assets/brand/cat-jump-still.webp") },
  eat: { play: require("../../assets/brand/cat-eat.webp"), still: require("../../assets/brand/cat-eat-still.webp") },
  read: { play: require("../../assets/brand/cat-read.webp"), still: require("../../assets/brand/cat-read-still.webp") },
  code: { play: require("../../assets/brand/cat-code.webp"), still: require("../../assets/brand/cat-code-still.webp") },
  plan: { play: require("../../assets/brand/cat-plan.webp"), still: require("../../assets/brand/cat-plan-still.webp") },
};
export type CatAsset = keyof typeof CATS;

/** As on the web: a badge this small rests on one frame, and so does every cat when the phone asks for less motion. */
const STILL_MAX = 64;

/** `size`: the side of the square the cat fits in. Decorative. */
export function Cat({ accent, size = 120, asset = "lift", testID = "cat" }: { accent: string; size?: number; asset?: CatAsset; testID?: string }) {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled()?.then((on) => !gone && setCalm(on));
    return () => {
      gone = true;
    };
  }, []);
  const { play, still } = CATS[asset];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image testID={`${testID}-image`} source={calm || size <= STILL_MAX ? still : play} style={{ width: size, height: size }} contentFit="contain" tintColor={accent} />
    </View>
  );
}
