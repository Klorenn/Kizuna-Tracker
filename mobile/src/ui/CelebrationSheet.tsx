import { useEffect, useRef, type ReactNode } from "react";
import { View } from "react-native";
import { Cat, type CatAsset } from "../components/Cat";
import { useTheme } from "../theme/ThemeProvider";
import { Button } from "./Button";
import { Sheet } from "./Sheet";

/** One pass of the cat plus a short tail, as on the web. */
const AUTO_CLOSE_MS = 6_500;

/** Small celebration with the cat. Closes by itself after one pass, unless the person touches it. */
export function CelebrationSheet({ open, title, asset, onClose, children }: { open: boolean; title: string; asset: CatAsset; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => {
    if (!open) return;
    timer.current = setTimeout(() => close.current(), AUTO_CLOSE_MS);
    return cancel;
  }, [open]);
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <View onTouchStart={cancel} style={{ gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Cat accent={colors.cat} size={104} asset={asset} />
          <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 4 }}>{children}</View>
        </View>
        <Button label="Listo" onPress={onClose} />
      </View>
    </Sheet>
  );
}
