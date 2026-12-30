import { useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote } from "../ui";

/** Creditor-only control: marks (or unmarks) every given debt as paid. */
export function DebtButton({ debtIds, paid, label, variant = "secondary" }: { debtIds: string[]; paid: boolean; label: string; variant?: "secondary" | "ghost" }) {
  const save = useAction();
  const client = useQueryClient();
  const run = async () => {
    const done = await save.run(async () => {
      for (const id of debtIds) {
        const r = await actions.deudas.setDebtPaid(id, paid);
        if (!r.ok) return r;
      }
      return { ok: true as const };
    });
    // some of them may be saved, or this copy is old: read again either way
    if (!done) void client.invalidateQueries();
  };
  return (
    <View style={{ gap: 8 }}>
      <Button label={label} variant={variant} icon={variant === "secondary" ? "check" : undefined} pending={save.pending} onPress={() => void run()} />
      <FieldNote error={save.error} />
    </View>
  );
}
