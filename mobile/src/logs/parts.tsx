import { Children, useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { holdCelebrations } from "@/lib/celebration-bus";
import { Cat, type CatAsset } from "../components/Cat";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Input, Txt, type InputProps } from "../ui";

/** Children side by side, same width. */
export function Cols({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>{Children.map(children, (c) => (c ? <View style={{ flex: 1 }}>{c}</View> : null))}</View>;
}

/** Inset block inside a form (a small form, a question). */
export function Inset({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  return <View style={{ gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.field }}>{children}</View>;
}

export const NumberInput = (props: InputProps) => <Input mono keyboardType="number-pad" autoComplete="off" {...props} />;

/** The cat and the line over a check-in form. */
export function Intro({ asset, children }: { asset: CatAsset; children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Cat accent={colors.cat} size={48} asset={asset} />
      <Txt v="small" color="muted" style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}

/** The question before deleting, in place: Cancelar / Borrar. */
export function ConfirmInline({ text, pending, onCancel, onConfirm }: { text: string; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Inset>
      <Txt v="small">{text}</Txt>
      <Cols>
        <Button label="Cancelar" variant="secondary" disabled={pending} onPress={onCancel} />
        <Button label="Borrar" pending={pending} onPress={onConfirm} />
      </Cols>
    </Inset>
  );
}

/** "Borrar ..." that asks first. */
export function DeleteInline({ label, text, pending, onConfirm }: { label: string; text: string; pending: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) return <ConfirmInline text={text} pending={pending} onCancel={() => setAsking(false)} onConfirm={onConfirm} />;
  return <Button label={label} variant="ghost" disabled={pending} onPress={() => setAsking(true)} />;
}

/** While a check-in form is open Hoy opens no celebration on top of it (one sheet at a time). */
export function useHoldCelebrations(on: boolean) {
  useEffect(() => (on ? holdCelebrations() : undefined), [on]);
}

/** A chip does not cut its own text: a long title is shortened here. */
export const chipTitle = (title: string) => (title.length > 32 ? `${title.slice(0, 31).trimEnd()}…` : title);
