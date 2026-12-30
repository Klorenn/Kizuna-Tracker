import { useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { retosOfPreview } from "@/components/groups/join/logic";
import { memberCountLabel, retoLine } from "@/components/groups/list/format";
import { FUND_DISCLAIMER } from "@/domain/group-fines";
import { TOO_MANY_COPY } from "@/domain/group-invite";
import { ALREADY_MEMBER_COPY } from "@/domain/group-join";
import { formatCLP } from "@/domain/ledger";
import type { GroupResult, GroupRetoEntry, GroupRetoHabitChoice } from "@/lib/groups-contract";
import { useAction } from "../api/use-action";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, Screen, Txt } from "../ui";
import { GROUP, loadInvite, loadPublicView, useHabitOptions, type HabitOptions, type Invite } from "./data";
import { HabitLinks } from "./HabitLinks";
import { NotFound } from "./NotFound";
import { GroupIconTile, NumText } from "./parts";

/** A group seen from outside: what it asks and how many people it has, never who they are; then how to join. */
function GroupPreview({ title, group, retos, options, member, groupHref, join, onJoined, children }: {
  title: string;
  group: { icon: string; color: string; memberCount: number; full: boolean; description?: string | null };
  retos: GroupRetoEntry[];
  options: HabitOptions;
  member: boolean;
  groupHref: string;
  join: (links: GroupRetoHabitChoice[]) => Promise<GroupResult<{ id: string }>>;
  onJoined: (id: string) => void;
  children?: ReactNode;
}) {
  const open = useOpen();
  const save = useAction();
  const [done, setDone] = useState(false);
  // the invitation may not know it yet: the answer of the join does
  const inside = member || save.error === ALREADY_MEMBER_COPY;
  return (
    <Card style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
      <GroupIconTile icon={group.icon} color={group.color} large />
      <View style={{ gap: 4 }}>
        <Txt v="title" center accessibilityRole="header">{title}</Txt>
        {group.description ? <Txt color="muted" center>{group.description}</Txt> : null}
        {retos.map((r) => <NumText key={r.id} color="muted" center>{retoLine(r)}</NumText>)}
        <NumText v="small" color="muted" center>{memberCountLabel(group.memberCount)}</NumText>
      </View>
      {inside || group.full ? null : children}
      {inside ? (
        <>
          <Txt center>Ya eres parte de este grupo.</Txt>
          <Button label="Ver el grupo" onPress={() => open(groupHref, "replace")} />
        </>
      ) : group.full ? <Txt center>Este grupo está completo.</Txt> : (
        <HabitLinks
          retos={retos}
          options={options}
          submit="Unirme"
          pending={save.pending || done}
          error={save.error}
          onSubmit={(links) => void save.run(() => join(links), {
            success: (r) => {
              setDone(true);
              onJoined(r.data.id);
            },
          })}
        />
      )}
    </Card>
  );
}

/** /grupos/<id>/vista: a public group before joining. */
export function VistaGrupoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const open = useOpen();
  const view = useSaved(["grupo-publico", id], (c) => loadPublicView(c, id));
  const options = useHabitOptions();
  const member = view.data?.member ?? false;
  useEffect(() => {
    if (member) open(`/grupos/${id}`, "replace");
  }, [member, id, open]);
  if (view.data && !view.data.preview && !member) return <NotFound back="/grupos/explorar" />;
  const preview = view.data?.preview;
  return (
    <Screen title="Explorar grupos" back="/grupos/explorar" saved={[view, options]}>
      {preview && options.data ? (
        <GroupPreview title={preview.name} group={preview} retos={preview.retos} options={options.data} member={false} groupHref={`/grupos/${id}`} join={(links) => GROUP.joinPublic(id, links)} onJoined={(g) => open(`/grupos/${g}`, "replace")} />
      ) : null}
    </Screen>
  );
}

function FineNote({ fine }: { fine: NonNullable<Extract<Invite, { kind: "found" }>["fine"]> }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ alignSelf: "stretch", gap: 4, borderRadius: radius.md, backgroundColor: colors.field, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Txt v="bodyStrong">{`Multa: ${formatCLP(fine.amount)} por semana incumplida`}</Txt>
      <Txt v="small" color="muted">{`Para: ${fine.purpose}`}</Txt>
      <Txt v="small">La multa solo aplica si la aceptas.</Txt>
      <Txt v="small" color="muted">{FUND_DISCLAIMER}</Txt>
    </View>
  );
}

/** /g/<code>: the invitation. After joining a group with a fine, the person lands on the fund to answer it. */
export function InvitacionScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const open = useOpen();
  const invite = useSaved(["grupo-invitacion", code], (c) => loadInvite(c, code));
  const options = useHabitOptions();
  const found = invite.data?.kind === "found" ? invite.data : null;
  return (
    <Screen back="/grupos" saved={found ? [invite, options] : invite}>
      {invite.data?.kind === "blocked" ? <Card pad><Txt>{TOO_MANY_COPY}</Txt></Card> : null}
      {invite.data?.kind === "gone" ? (
        <Card style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
          <Txt v="bodyStrong" center>Este enlace ya no sirve. Pide uno nuevo.</Txt>
          <Button label="Ir a Grupos" variant="secondary" small style={{ alignSelf: "center" }} onPress={() => open("/grupos", "replace")} />
        </Card>
      ) : null}
      {found && options.data ? (
        <GroupPreview
          title={`Te invitaron a ${found.preview.name}`}
          group={found.preview}
          retos={retosOfPreview(found.preview)}
          options={options.data}
          member={found.memberGroupId !== null}
          groupHref={found.memberGroupId ? `/grupos/${found.memberGroupId}` : "/grupos"}
          join={(links) => GROUP.join(code, links)}
          onJoined={(id) => open(`/grupos/${id}${found.fine ? "?seccion=fondo&unido=1" : ""}`, "replace")}
        >
          {found.fine ? <FineNote fine={found.fine} /> : null}
        </GroupPreview>
      ) : null}
    </Screen>
  );
}
