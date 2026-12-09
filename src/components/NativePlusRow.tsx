"use client";

import { Sparkle } from "@phosphor-icons/react";
import { ListRow } from "@/components/ui/ListRow";
import { useNativeShell } from "@/components/NativeShell";

/** Plus is purchased in Google Play, so its entry point only appears inside the Android app. */
export function NativePlusRow() {
  const native = useNativeShell();
  if (!native) return null;
  return (
    <ListRow
      href="kizuna://app/premium"
      icon={<Sparkle size={20} weight="light" />}
      label="Kizuna Plus"
      hint="Estadísticas avanzadas, personalización y exportación"
      chevron
    />
  );
}
