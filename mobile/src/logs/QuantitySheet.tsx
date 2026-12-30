import { useMemo, useState } from "react";
import { View } from "react-native";
import { safeTimeZone } from "@/domain/dates";
import { formatAmount, progressLabel, type QuantityConfig } from "@/domain/quantity";
import { parseTypedAmountResult } from "@/lib/quantity-input";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Input, Sheet, TextButton, Txt } from "../ui";
import { useHoldCelebrations } from "./parts";

/** One sum of today. `saved` is false while it waits for the server (no "Quitar" until then). */
export type QuantityEntryView = { id: string; amount: number; at: string; saved: boolean };

type PanelProps = {
  config: QuantityConfig;
  /** today's total, base units */
  total: number;
  /** today's sums, oldest first */
  entries: QuantityEntryView[];
  timeZone: string;
  /** a sum already in base units */
  onAdd: (amount: number) => void;
  onRemove: (entryId: string) => Promise<void> | void;
  /** notices (a refused sum, offline, pending count) */
  messages?: string[];
};

/** "Cantidad de hoy": adds a free amount, and shows or removes today's sums. */
export function QuantitySheet({ open, onClose, ...panel }: PanelProps & { open: boolean; onClose: () => void }) {
  useHoldCelebrations(open);
  return (
    <Sheet open={open} title="Cantidad de hoy" onClose={onClose}>
      <QuantityPanel {...panel} />
    </Sheet>
  );
}

export function QuantityPanel({ config, total, entries, timeZone, onAdd, onRemove, messages = [] }: PanelProps) {
  const { colors } = useTheme();
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const hour = useMemo(() => new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: safeTimeZone(timeZone) }), [timeZone]);
  const last = [...entries].reverse().find((e) => e.saved) ?? null;
  // plural unit word ("ml", "vasos", "pasos", the custom label)
  const unit = formatAmount(2, config).replace(/^[\d.,]+\s/, "");

  function submit() {
    const parsed = parseTypedAmountResult(raw, config);
    if (!parsed.ok) return setError(parsed.error);
    setError(null);
    onAdd(parsed.amount);
    setRaw("");
  }
  async function remove(id: string) {
    setPending(true);
    try {
      await onRemove(id);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Txt v="mono" accessibilityLiveRegion="polite">{progressLabel(total, config)}</Txt>
      {messages.map((m) => <FieldNote key={m} error={m} />)}
      <View style={{ gap: 12 }}>
        <Input
          label={`Otra cantidad (${unit})`}
          mono
          keyboardType="decimal-pad"
          autoComplete="off"
          value={raw}
          error={error}
          onSubmitEditing={submit}
          onChangeText={(v) => {
            setRaw(v);
            setError(null);
          }}
        />
        <Button label="Sumar" onPress={submit} />
      </View>
      {entries.length === 0 ? (
        <Txt v="small" color="muted">Aún no sumas nada hoy.</Txt>
      ) : (
        <View>
          {entries.map((e, i) => (
            <View key={e.id} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <Txt v="mono" style={{ flex: 1 }}>{`${hour.format(new Date(e.at))} · +${formatAmount(e.amount, config)}${e.saved ? "" : " · guardando"}`}</Txt>
              {e.saved ? <TextButton label="Quitar" disabled={pending} onPress={() => void remove(e.id)} /> : null}
            </View>
          ))}
        </View>
      )}
      {last ? <Button label="Deshacer la última" variant="secondary" disabled={pending} onPress={() => void remove(last.id)} /> : null}
    </>
  );
}
