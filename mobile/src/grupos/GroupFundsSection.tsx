import { useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { RULE_LINE } from "@/components/groups/fund/fund-logic";
import { formatCLP } from "@/domain/ledger";
import type { MyFundDebts } from "@/lib/groups-fines-contract";
import { useOpen } from "../nav/open-path";
import { ListRow, ListSection, SectionHeader, Txt } from "../ui";
import { LoadFailed } from "../habits/LoadFailed";

/**
 * "Fondos de grupo" of Deudas: what the person owes to each fund and what is pending in the funds they administer. `null` is
 * a failed read (never a $0); with nothing pending the section is absent. Each row opens that group's fund.
 */
export function GroupFundsSection({ data }: { data: MyFundDebts | null }) {
  const open = useOpen();
  const client = useQueryClient();
  if (data === null)
    return (
      <View style={{ gap: 8 }}>
        <SectionHeader label="Fondos de grupo" />
        <LoadFailed onRetry={() => void client.refetchQueries({ type: "active" })} />
      </View>
    );
  const owed = data.owed.filter((g) => g.pending > 0);
  const administered = data.administered.filter((g) => g.pending > 0);
  if (owed.length === 0 && administered.length === 0) return null;
  const row = (kind: string, g: MyFundDebts["owed"][number], before: string, after: string) => (
    <ListRow
      key={`${kind}-${g.groupId}`}
      label={<Txt>{before}<Txt v="mono">{formatCLP(g.pending)}</Txt>{after}</Txt>}
      accessibilityLabel={`${before}${formatCLP(g.pending)}${after}`}
      onPress={() => open(`/grupos/${g.groupId}?seccion=fondo`)}
    />
  );
  return (
    <ListSection label="Fondos de grupo" footer={RULE_LINE}>
      {owed.map((g) => row("owed", g, "Le debes ", ` al fondo de ${g.groupName}`))}
      {administered.map((g) => row("admin", g, `${g.groupName}: `, " pendiente en el fondo"))}
    </ListSection>
  );
}
