import { useRef, useState } from "react";
import { View } from "react-native";
import { cardLines } from "@/components/groups/list/format";
import { openJoinLink } from "@/components/groups/list/open-link";
import { canCreateGroup } from "@/domain/group-habits";
import { GROUP_LIMITS, type GroupSummary } from "@/lib/groups-contract";
import { CatMark } from "../brand/CatMark";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { RetosGruposSwitch } from "../retos/RetosGruposSwitch";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, Input, Screen, SectionHeader, Sheet, Txt } from "../ui";
import { useMyGroups } from "./data";
import { GroupIconTile, NumText } from "./parts";
import { useTint } from "./tint";

function GroupCard({ group }: { group: GroupSummary }) {
  const { colors } = useTheme();
  const { solid } = useTint(group.color);
  const open = useOpen();
  const { retos, hoy, streak } = cardLines(group);
  const off = group.archived;
  return (
    <Card pad bar={off ? undefined : solid} onPress={() => open(`/grupos/${group.id}`)} label={[group.name, ...retos, off ? "Archivado" : hoy, off ? null : streak].filter(Boolean).join(", ")}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <GroupIconTile icon={group.icon} color={group.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="bodyStrong" color={off ? "muted" : "ink"} numberOfLines={1}>{group.name}</Txt>
          {retos.map((line) => <NumText key={line} v="small" color="muted" numberOfLines={1}>{line}</NumText>)}
        </View>
        <PhosphorIcon name="caret-right" color={colors.muted} />
      </View>
      {off ? <Txt v="small" color="muted">Archivado</Txt> : (
        <View style={{ gap: 4 }}>
          <NumText v="small">{hoy}</NumText>
          {streak ? <NumText v="small" color="muted">{streak}</NumText> : null}
        </View>
      )}
    </Card>
  );
}

/** "Tengo un enlace": a pasted link or a code opens its invitation. */
function JoinLinkSheet({ open: shown, onClose }: { open: boolean; onClose: () => void }) {
  const open = useOpen();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guard = useRef(false);
  const close = () => {
    guard.current = false;
    onClose();
  };
  const submit = () => {
    const r = openJoinLink({
      guard,
      value,
      joinHref: (code) => `/g/${code}`,
      navigate: (href) => {
        close();
        open(href);
      },
    });
    guard.current = false;
    setError(r && !r.ok ? r.error : null);
  };
  return (
    <Sheet open={shown} title="Tengo un enlace" onClose={close}>
      <Input
        label="Enlace o código de invitación"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        onSubmitEditing={submit}
        error={error}
        helper={error ? undefined : "Pega el enlace que te enviaron."}
      />
      <Button label="Continuar" onPress={submit} />
    </Sheet>
  );
}

function Groups({ groups }: { groups: GroupSummary[] }) {
  const open = useOpen();
  const [sheet, setSheet] = useState(false);
  const canCreate = canCreateGroup(groups);
  const active = groups.filter((g) => !g.archived);
  const archived = groups.filter((g) => g.archived);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {canCreate ? <Button label="Crear grupo" icon="plus" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => open("/grupos/nuevo")} /> : null}
          <Button label="Tengo un enlace" variant="secondary" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => setSheet(true)} />
        </View>
        <Button label="Explorar grupos" variant="secondary" onPress={() => open("/grupos/explorar")} />
        {canCreate ? null : <Txt v="small" color="muted">{`Ya estás en ${GROUP_LIMITS.groupsPerPerson} grupos. Sal de uno para crear otro.`}</Txt>}
      </View>
      {groups.length === 0 ? (
        <Card style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
          <CatMark width={101} />
          <Txt color="muted" center>Todavía no estás en ningún grupo. Crea uno o entra con un enlace de invitación.</Txt>
        </Card>
      ) : null}
      {active.map((g) => <GroupCard key={g.id} group={g} />)}
      {archived.length > 0 ? <SectionHeader label="Archivados" /> : null}
      {archived.map((g) => <GroupCard key={g.id} group={g} />)}
      <JoinLinkSheet open={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

export function GruposScreen() {
  const groups = useMyGroups();
  return (
    <Screen title="Grupos" back="/retos" saved={groups}>
      <RetosGruposSwitch current="grupos" />
      {groups.data ? <Groups groups={groups.data} /> : null}
    </Screen>
  );
}
