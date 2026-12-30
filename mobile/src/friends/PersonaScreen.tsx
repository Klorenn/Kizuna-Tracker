import { useLocalSearchParams } from "expo-router";
import { localDate } from "@/domain/dates";
import { useSaved } from "../data/use-saved";
import { Button, Card, EmptyState, Screen } from "../ui";
import { FriendProfileView } from "./FriendProfileView";
import { loadPersona, type PersonaData } from "./load";
import { useGoTab } from "./parts";
import { PublicProfile } from "./PublicProfile";

/** /@usuario */
export function PersonaScreen() {
  const username = (useLocalSearchParams<{ username: string }>().username ?? "").toLowerCase();
  const persona = useSaved(["persona", username], (client, userId) => loadPersona(client, userId, username));
  return (
    <Screen back="/amigos" saved={persona} testID="persona">
      {persona.data ? <Persona data={persona.data} /> : null}
    </Screen>
  );
}

function Persona({ data }: { data: PersonaData }) {
  const goTab = useGoTab();
  if (data.view === "friend") return <FriendProfileView {...data} today={localDate(new Date(), data.timezone)} />;
  if (data.view === "public") return <PublicProfile {...data} />;
  return (
    <Card>
      <EmptyState title="Perfil no disponible" body="Este perfil no existe o no tiene hábitos públicos." action={<Button small style={{ alignSelf: "center" }} label="Ir a Kizuna" onPress={() => goTab("/")} />} />
    </Card>
  );
}
