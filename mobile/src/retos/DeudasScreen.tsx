import { View } from "react-native";
import { formatCLP } from "@/domain/ledger";
import { useSaved } from "../data/use-saved";
import { GroupFundsSection } from "../grupos/GroupFundsSection";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Card, ListCard, Screen, Txt } from "../ui";
import { Pill } from "./ChallengeCard";
import { DebtButton } from "./DebtButton";
import { deudas } from "./load";
import { Section } from "./parts";

export function DeudasScreen() {
  const saved = useSaved(["deudas"], deudas);
  return (
    <Screen title="Deudas" back="/perfil" saved={saved}>
      {saved.data ? <Deudas data={saved.data} /> : null}
    </Screen>
  );
}

const ROW = { gap: 12, paddingHorizontal: 16, paddingVertical: 12 } as const;

function Deudas({ data: { totalLine, funds, friends, history } }: { data: Awaited<ReturnType<typeof deudas>> }) {
  const { colors } = useTheme();
  return (
    <>
      <Card bar={colors.accent} style={{ gap: 4, padding: 16, paddingLeft: 19 }}>
        <Txt v="small" color="muted">Saldo neto</Txt>
        <Txt v="title">{totalLine}</Txt>
        <Txt v="small" color="muted">La app solo registra deudas. El pago se hace fuera de la app.</Txt>
      </Card>
      <GroupFundsSection data={funds} />
      {friends.length === 0 ? (
        <Card pad><Txt color="muted">Aún no tienes deudas. Aparecen cuando alguien no cumple un reto.</Txt></Card>
      ) : (
        <>
          <Section label="Por amigo">
            <ListCard>
              {friends.map((f) => (
                <View key={f.id} style={ROW}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Avatar name={f.fullName} src={f.src} preset={f.preset} deleted={f.deleted} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Txt v="bodyMedium">{f.title}</Txt>
                      <Txt v="small" color="muted">{f.sub}</Txt>
                    </View>
                  </View>
                  {f.payable ? <DebtButton debtIds={[f.payable]} paid label="Marcar como pagada" /> : null}
                </View>
              ))}
            </ListCard>
          </Section>
          <Section label="Historial">
            <ListCard>
              {history.map((d) => (
                <View key={d.id} style={ROW}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Txt>{`${d.who} → ${d.to}`}</Txt>
                      <Txt v="small" color="muted">{d.reason}</Txt>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Txt v="mono">{formatCLP(d.amount)}</Txt>
                      <Pill icon={d.paid ? "check" : "clock"}>{d.paid ? "Pagada" : "Pendiente"}</Pill>
                    </View>
                  </View>
                  {d.action === "unmark" ? <DebtButton debtIds={[d.id]} paid={false} label="Desmarcar como pagada" variant="ghost" /> : null}
                  {d.action === "mark" ? <DebtButton debtIds={[d.id]} paid label="Marcar como pagada" /> : null}
                </View>
              ))}
            </ListCard>
          </Section>
        </>
      )}
    </>
  );
}
