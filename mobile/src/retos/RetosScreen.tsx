import { View } from "react-native";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { Button, Card, EmptyState, IconButton, Screen, TextButton, Txt } from "../ui";
import { ChallengeCard, type ChallengeCardData } from "./ChallengeCard";
import { retos } from "./load";
import { Section, useRefreshOnFocus } from "./parts";
import { ClosePractice } from "./PracticeForm";
import { RetosGruposSwitch } from "./RetosGruposSwitch";

export function RetosScreen() {
  const open = useOpen();
  const saved = useSaved(["retos"], retos);
  useRefreshOnFocus(saved);
  return (
    <Screen title="Retos" saved={saved} actions={<IconButton icon="plus" label="Nuevo reto" color="accent" size={24} onPress={() => open("/retos/nuevo")} />}>
      <RetosGruposSwitch current="retos" />
      {saved.data ? <Retos data={saved.data} /> : null}
    </Screen>
  );
}

function Retos({ data: { active, proposed, done, practice } }: { data: Awaited<ReturnType<typeof retos>> }) {
  const open = useOpen();
  const none = active.length + proposed.length + done.length === 0;
  const cards = (list: ChallengeCardData[]) => list.map((c) => <ChallengeCard key={c.id} data={c} />);
  return (
    <>
      {none ? (
        <Card>
          <EmptyState
            title="Aún no tienes retos"
            body="Rétate con un amigo a cumplir un hábito y decidan qué se juegan, o nada."
            action={
              <View style={{ alignSelf: "stretch", gap: 8 }}>
                <Button label="Nuevo reto" onPress={() => open("/retos/nuevo")} />
                {practice ? null : <Button label="Probar un reto solo" variant="secondary" onPress={() => open("/retos/practica")} />}
              </View>
            }
          />
        </Card>
      ) : null}
      {/* Activos first: the live match is the decision; proposals and practice sit below. */}
      {active.length > 0 ? <Section label="Activos">{cards(active)}</Section> : null}
      {proposed.length > 0 ? <Section label="Propuestos" note={String(proposed.length)}>{cards(proposed)}</Section> : null}
      {practice ? (
        <Card pad>
          <View style={{ gap: 4 }}>
            <Txt v="smallMedium" color="accent">Práctica</Txt>
            <Txt v="bodyMedium">{practice.name}</Txt>
            <Txt v="small">{practice.line}</Txt>
            <Txt v="small" color="muted">Esto es un ensayo. No entra en Deudas.</Txt>
          </View>
          <Button label="Ver la práctica" variant="secondary" onPress={() => open("/retos/practica")} />
          <ClosePractice id={practice.id} />
        </Card>
      ) : null}
      {done.length > 0 ? <Section label="Terminados">{cards(done)}</Section> : null}
      {none ? null : (
        <View style={{ alignItems: "center" }}>
          <TextButton label="Ver deudas" onPress={() => open("/deudas")} />
        </View>
      )}
    </>
  );
}
