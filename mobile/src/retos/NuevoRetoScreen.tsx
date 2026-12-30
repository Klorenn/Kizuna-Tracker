import { useLocalSearchParams } from "expo-router";
import { newChallengeView } from "@/app/(app)/retos/nuevo/nuevo-data";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { routeFor } from "../nav/routes";
import { Button, Card, Screen, Txt } from "../ui";
import { ChallengeForm } from "./ChallengeForm";
import { nuevo } from "./load";
import { useGoTo } from "./parts";

export function NuevoRetoScreen() {
  const link = useLocalSearchParams<{ habito?: string; amigo?: string; reto?: string }>();
  const saved = useSaved(["retos", "nuevo"], nuevo);
  const open = useOpen();
  const goTo = useGoTo();
  const v = saved.data ? newChallengeView(saved.data, link) : null;
  return (
    <Screen title={v?.title ?? "Nuevo reto"} back={routeFor(v?.back.href) ?? "/retos"} saved={saved}>
      {!saved.data || !v ? null : v.fromHabit?.visibility === "private" ? (
        <Card pad>
          <Txt>Este hábito es solo para ti. Cámbialo a Amigos o Público para retar.</Txt>
          <Button label="Cambiar visibilidad" variant="secondary" onPress={() => open(`/habitos/${v.fromHabit?.id}`)} />
        </Card>
      ) : saved.data.friends.length === 0 ? (
        <Card pad>
          <Txt>Solo puedes retar a tus amigos. Agrega a alguien primero.</Txt>
          <Button label="Ir a Amigos" variant="secondary" onPress={() => goTo("/amigos")} />
          <Button label="Probar un reto solo" variant="secondary" onPress={() => open("/retos/practica")} />
        </Card>
      ) : v.options.length === 0 ? (
        <Card pad>
          <Txt>Necesitas un hábito visible para tus amigos (Amigos o Público) para crear un reto.</Txt>
          <Button label="Crear hábito" variant="secondary" onPress={() => open("/habitos/nuevo")} />
        </Card>
      ) : (
        <ChallengeForm
          key={v.addMode ? v.addMode.terms.id : "nuevo"}
          friends={saved.data.friends}
          habits={v.options}
          initialHabitId={v.fromHabit?.id ?? null}
          habitLocked={Boolean(v.fromHabit)}
          initialRivalId={v.fromFriend?.id ?? null}
          openTerms={saved.data.openTerms}
          initialMode={v.addMode ? "sub" : "new"}
          initialChallengeId={v.addMode?.terms.id ?? null}
        />
      )}
    </Screen>
  );
}
