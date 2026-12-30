import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Person } from "@/lib/discover-data";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Txt } from "../ui";
import { RoundButton, useSynced } from "./parts";
import { PersonLink, PersonRow, type PersonRowData } from "./PersonRow";

/** Same height as the buttons, so a row never moves when its state changes. */
function StatusText({ children, large = false }: { children: string; large?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ minHeight: large ? 48 : 44, alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: large ? 8 : 4 }}>
      <PhosphorIcon name="check" size={large ? 20 : 16} color={colors.muted} />
      <Txt v={large ? "body" : "small"} color="muted" center style={{ flexShrink: 1 }}>{children}</Txt>
    </View>
  );
}

export type RowState = "none" | "sent" | "incoming" | "accepted";
const START: Record<Person["relation"], RowState> = { none: "none", outgoing: "sent", incoming: "incoming" };
const SLOT = { alignSelf: "stretch", paddingHorizontal: 8 } as const;

/**
 * A person from discover_people with the action their relation calls for: "Agregar", "Solicitud enviada", or accept / reject
 * a request they sent you. The row keeps its own state; `onDone` tells the list, which must keep the row where it is (and
 * give the state back in `answered` if it can unmount rows).
 */
export function DiscoverPersonRow({ person, answered, onDone }: { person: Person; answered?: RowState; onDone?: (state: RowState) => void }) {
  const [state, setState] = useState<RowState>(answered ?? START[person.relation]);
  const save = useAction();
  const done = (next: RowState) => {
    setState(next);
    onDone?.(next);
  };
  let action: ReactNode;
  if (state === "sent") action = <StatusText>Solicitud enviada</StatusText>;
  else if (state === "accepted") action = <StatusText>Ya son amigos</StatusText>;
  else if (state === "incoming")
    action = (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <RoundButton icon="x" label={`Rechazar a ${person.displayName}`} disabled={save.pending} onPress={() => void save.run(() => actions.amigos.declineFriendRequest(person.id), { success: () => done("none") })} />
        <RoundButton icon="check" filled label={`Aceptar a ${person.displayName}`} disabled={save.pending} onPress={() => void save.run(() => actions.amigos.acceptFriendRequestFrom(person.id), { success: () => done("accepted") })} />
      </View>
    );
  else
    action = (
      <Button
        small
        icon="user-plus"
        label="Agregar"
        accessibilityLabel={`Agregar a ${person.displayName}`}
        pending={save.pending}
        style={SLOT}
        onPress={() => void save.run(() => actions.amigos.sendFriendRequest(person.id), { success: (r) => done(r.status === "accepted" ? "accepted" : "sent") })}
      />
    );
  return <PersonRow person={person} action={action} notice={save.error ? <FieldNote error={save.error} /> : null} />;
}

/** A request the person sent, in Solicitudes > Enviadas: "Cancelar" withdraws it. */
export function SentRequestRow({ person }: { person: PersonRowData & { id: string } }) {
  const save = useAction();
  return (
    <PersonRow
      person={person}
      showMeta={false}
      action={<Button small variant="secondary" label="Cancelar" accessibilityLabel={`Cancelar solicitud a ${person.displayName}`} pending={save.pending} style={SLOT} onPress={() => void save.run(() => actions.amigos.cancelFriendRequest(person.id))} />}
      notice={save.error ? <FieldNote error={save.error} /> : null}
    />
  );
}

function Respond({ id, name }: { id: string; name: string }) {
  const save = useAction();
  const respond = (accept: boolean) => void save.run(() => actions.amigos.respondFriendRequest(id, accept));
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="secondary" icon="x" label="Rechazar" accessibilityLabel={`Rechazar a ${name}`} disabled={save.pending} style={{ flex: 1 }} onPress={() => respond(false)} />
        <Button icon="check" label="Aceptar" accessibilityLabel={`Aceptar a ${name}`} disabled={save.pending} style={{ flex: 1 }} onPress={() => respond(true)} />
      </View>
      <FieldNote error={save.error} />
    </>
  );
}

/** A request someone sent you, in Solicitudes. */
export function FriendRequestRow({ id, displayName, username, avatar = null, avatarPreset = null }: { id: string; displayName: string; username: string; avatar?: string | null; avatarPreset?: number | null }) {
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row" }}>
        <PersonLink person={{ username, displayName, avatarSrc: avatar, avatarPreset }} />
      </View>
      <Respond id={id} name={displayName} />
    </View>
  );
}

/** The same request on the person's profile, which becomes a friend's profile on accept. */
export function RequestButtons({ friendshipId, name }: { friendshipId: string; name: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small" color="muted">{`${name} te envió una solicitud de amistad.`}</Txt>
      <Respond id={friendshipId} name={name} />
    </View>
  );
}

/** "Agregar amigo" by @usuario (public profile). `incoming`: they already asked, so the button accepts. */
export function AddFriendButton({ username, initial = "idle", compact = false, incoming = false }: { username: string; initial?: "idle" | "pending" | "accepted"; compact?: boolean; incoming?: boolean }) {
  const [status, setStatus] = useSynced(initial);
  const save = useAction();
  if (status !== "idle") return <StatusText large>{status === "accepted" ? "Ya son amigos" : "Solicitud enviada"}</StatusText>;
  return (
    <View style={{ gap: 8 }}>
      <Button
        small={compact}
        icon="user-plus"
        label={incoming ? (compact ? "Aceptar" : "Aceptar solicitud") : compact ? "Agregar" : "Agregar amigo"}
        pending={save.pending}
        onPress={() => void save.run(() => actions.amigos.addFriendByUsername(username), { success: (r) => setStatus(r.status) })}
      />
      <FieldNote error={save.error} />
    </View>
  );
}
