import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { copyLink, type Overlay } from "@/components/groups/detail/group-view";
import { EMPTY_MARCA, retoOf } from "@/components/groups/detail/reto-form";
import { formatInviteCode } from "@/domain/groups";
import type { GroupBoardRow, GroupDetail, GroupResult, GroupVisibility } from "@/lib/groups-contract";
import { useAction } from "../api/use-action";
import { useTheme } from "../theme/ThemeProvider";
import { Button, ConfirmSheet, FieldNote, IconButton, Input, ListRow, ListSection, SectionHeader, Sheet, Txt } from "../ui";
import { AdminsBody, CommitmentForm, EditGroupForm, MemberMenu, RetoForm } from "./AdminForms";
import { GROUP } from "./data";
import { LoadFailed } from "../habits/LoadFailed";
import { Mono, PersonLink, Rows } from "./parts";
import { VisibilityChoice } from "./RetoFields";

/** The invitation: the link and the code, each with its copy button. */
function InviteSheet({ link, error, onRetry, onClose }: { link: { url: string; code: string } | null; error: string | null; onRetry: () => void; onClose: () => void }) {
  const { colors } = useTheme();
  const [copied, setCopied] = useState<"link" | "code" | "failed" | null>(null);
  const copy = async (text: string, what: "link" | "code") =>
    setCopied((await copyLink(text, { writeText: async (t) => void (await Clipboard.setStringAsync(t)) })) === "copied" ? what : "failed");
  const field = (label: string, value: string) => <Input label={label} mono value={value} showSoftInputOnFocus={false} selectTextOnFocus caretHidden />;
  return (
    <Sheet open title="Invitar al grupo" onClose={onClose}>
      {link ? (
        <>
          <Txt color="muted">Cualquiera con este enlace puede unirse al grupo mientras haya lugar. Vence en <Mono>7</Mono> días.</Txt>
          {field("Enlace de invitación", link.url)}
          <Button label={copied === "link" ? "Enlace copiado" : "Copiar enlace"} icon={copied === "link" ? "check" : undefined} onPress={() => void copy(link.url, "link")} />
          <Txt color="muted">O comparte el código: se escribe en «Tengo un enlace».</Txt>
          {field("Código de invitación", formatInviteCode(link.code))}
          <Button variant="secondary" label={copied === "code" ? "Código copiado" : "Copiar código"} icon={copied === "code" ? "check" : undefined} onPress={() => void copy(formatInviteCode(link.code), "code")} />
          <FieldNote error={copied === "failed" ? "No pudimos copiar el enlace. Selecciónalo y cópialo a mano." : null} />
        </>
      ) : error ? (
        <>
          <FieldNote error={error} />
          <Button variant="secondary" label="Reintentar" onPress={onRetry} />
        </>
      ) : (
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
          <ActivityIndicator color={colors.accent} />
          <Txt v="small" color="muted">Creando enlace…</Txt>
        </View>
      )}
    </Sheet>
  );
}

type Open =
  | { kind: "invite" | "edit" | "commitment" | "add-reto" | "pick-change" | "pick-archive" | "archive" | "admins" | "leave" }
  | { kind: "change-reto" | "archive-reto"; retoId: string }
  | { kind: "member" | "remove"; userId: string };

/**
 * "Miembros": the people, and what each one can do about the group. Admins invite, manage members and change the group;
 * everyone can leave. An archived group is read-only. A sheet stays open while its write runs and shows its error.
 */
export function Members({ detail, members, myUserId, fineActive, onPatch, onLeft, onRetry }: {
  detail: GroupDetail; members: GroupBoardRow[] | null; myUserId: string; fineActive: boolean; onPatch: (o: Partial<Overlay>) => void; onLeft: () => void; onRetry: () => void;
}) {
  const save = useAction();
  const visibility = useAction();
  const invite = useAction();
  const [open, setOpen] = useState<Open | null>(null);
  const [link, setLink] = useState<{ url: string; code: string } | null>(null);
  const [seen, setSeen] = useState<GroupVisibility | null>(null);
  const { id, retos } = detail;
  const admin = !detail.archived && detail.role === "admin";
  const staying = retos.filter((r) => !r.archivesFrom);

  const show = (next: Open | null) => {
    save.setError(null);
    setOpen(next);
  };
  /** One link per visit: opening the sheet again shows the same one. */
  const createLink = () => (link ? undefined : void invite.run(() => GROUP.createInvite(id), { refresh: false, success: (r) => setLink(r.data) }));
  const close = () => (save.pending ? undefined : show(null));
  /** Runs the write of the open sheet and closes it when the server accepts. */
  const act = <T,>(call: () => Promise<GroupResult<T>>, done?: (data: T) => void, keep = false) =>
    save.run(call as () => Promise<{ ok: true; data: T }>, {
      success: (r) => {
        done?.(r.data);
        if (!keep) setOpen(null);
      },
    });
  const setAdmin = (m: GroupBoardRow, keep = false) => {
    const role = m.role === "admin" ? "member" : "admin";
    void act(() => GROUP.setAdmin(id, m.userId, role === "admin"), () => onPatch({ roles: { [m.userId]: role } }), keep);
  };

  const form = { pending: save.pending, error: save.error };
  const confirm = (title: string, body: string, label: string, onConfirm: () => unknown, onClose: () => void = close) => <ConfirmSheet open title={title} body={body} confirm={label} error={save.error} onConfirm={onConfirm} onClose={onClose} />;
  const pick = (title: string, options: typeof retos, kind: "change-reto" | "archive-reto") => (
    <Sheet open title={title} onClose={close}>
      {options.map((r) => <Button key={r.id} variant="secondary" label={r.name} onPress={() => show({ kind, retoId: r.id })} />)}
    </Sheet>
  );

  const sheet = () => {
    if (!open) return null;
    const reto = "retoId" in open ? retos.find((r) => r.id === open.retoId) : undefined;
    const member = "userId" in open ? members?.find((m) => m.userId === open.userId) : undefined;
    switch (open.kind) {
      case "invite":
        return <InviteSheet link={link} error={invite.error} onRetry={createLink} onClose={close} />;
      case "edit":
        return (
          <Sheet open title="Editar grupo" onClose={close}>
            <EditGroupForm initial={{ name: detail.name, icon: detail.icon, color: detail.color, description: detail.description ?? "" }} {...form} onSubmit={(fields) => void act(() => GROUP.update(id, fields), () => onPatch({ fields }))} />
          </Sheet>
        );
      case "commitment":
        return (
          <Sheet open title="Cambiar compromiso" onClose={close}>
            <CommitmentForm initial={detail.commitment} {...form} onSubmit={(c) => void act(() => GROUP.setCommitment(id, c), (d) => onPatch({ pending: { ...c, effectiveFrom: d.effectiveFrom } }))} />
          </Sheet>
        );
      case "add-reto":
        return (
          <Sheet open title="Añadir reto" onClose={close}>
            <RetoForm initial={EMPTY_MARCA} fineActive={fineActive} {...form} onSubmit={(r) => void act(() => GROUP.addReto(id, r))} />
          </Sheet>
        );
      case "pick-change":
        return pick("Cambiar reto", retos, "change-reto");
      case "pick-archive":
        return pick("Archivar reto", staying, "archive-reto");
      case "change-reto":
        return reto ? (
          <Sheet open title="Cambiar reto" onClose={close}>
            <RetoForm initial={retoOf(reto)} change fineActive={fineActive} {...form} onSubmit={(r) => void act(() => GROUP.setReto(id, reto.id, r))} />
          </Sheet>
        ) : null;
      case "archive-reto":
        return reto ? confirm("Archivar reto", `¿Archivar ${reto.name}? Se aplica desde el próximo lunes.`, "Archivar reto", () => act(() => GROUP.archiveReto(id, reto.id))) : null;
      case "admins":
        return (
          <Sheet open title="Administradores" onClose={close}>
            <AdminsBody members={members?.filter((m) => m.userId !== myUserId) ?? null} {...form} onToggle={(m) => setAdmin(m, true)} />
          </Sheet>
        );
      case "archive":
        return confirm("Archivar grupo", `¿Archivar ${detail.name}? Nadie podrá registrar más en él.`, "Archivar grupo", () => act(() => GROUP.archive(id), () => onPatch({ archived: true })));
      case "leave":
        return confirm("Salir del grupo", `¿Salir de ${detail.name}? Tu hábito sigue siendo tuyo.`, "Salir del grupo", () => act(() => GROUP.leave(id), onLeft));
      case "member":
        return member ? (
          <Sheet open title={member.displayName} onClose={close}>
            <MemberMenu member={member} {...form} onToggle={() => setAdmin(member)} onRemove={() => show({ kind: "remove", userId: member.userId })} />
          </Sheet>
        ) : null;
      case "remove":
        return member
          ? confirm(member.displayName, `¿Sacar a ${member.displayName} del grupo? Su hábito sigue siendo suyo.`, "Sacar del grupo", () => act(() => GROUP.removeMember(id, member.userId), () => onPatch({ removed: [member.userId] })), () => (save.pending ? undefined : show({ kind: "member", userId: member.userId })))
          : null;
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <SectionHeader label="Miembros" />
        {admin ? <Button label="Invitar" icon="user-plus" onPress={() => { show({ kind: "invite" }); createLink(); }} /> : null}
        {members ? (
          <Rows items={members} id={(m) => m.userId}>
            {(m) => (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <PersonLink person={m} you={m.userId === myUserId} detail={m.role === "admin" ? "Administrador" : "Miembro"} />
                {admin && m.userId !== myUserId ? <IconButton icon="dots-three" weight="bold" label={`Opciones de ${m.displayName}`} onPress={() => show({ kind: "member", userId: m.userId })} /> : null}
              </View>
            )}
          </Rows>
        ) : <LoadFailed onRetry={onRetry} />}
      </View>

      {admin ? (
        <ListSection label="Administración">
          <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
            <VisibilityChoice value={seen ?? detail.visibility} disabled={visibility.pending} onChange={(v) => void visibility.run(() => GROUP.setVisibility(id, v), { success: () => setSeen(v) })} />
            <FieldNote error={visibility.error} />
          </View>
          <ListRow icon="pencil-simple" label="Editar grupo" chevron onPress={() => show({ kind: "edit" })} />
          <ListRow icon="plus" label="Añadir reto" chevron onPress={() => show({ kind: "add-reto" })} />
          {retos.length > 0 ? (
            <ListRow icon="target" label="Cambiar reto" chevron onPress={() => show(retos.length === 1 ? { kind: "change-reto", retoId: retos[0].id } : { kind: "pick-change" })} />
          ) : <ListRow icon="target" label="Cambiar compromiso" chevron onPress={() => show({ kind: "commitment" })} />}
          {staying.length > 1 ? <ListRow icon="archive" label="Archivar reto" chevron onPress={() => show({ kind: "pick-archive" })} /> : null}
          <ListRow icon="shield-check" label="Administradores" chevron onPress={() => show({ kind: "admins" })} />
          <ListRow icon="archive" label="Archivar grupo" tone="danger" onPress={() => show({ kind: "archive" })} />
        </ListSection>
      ) : null}
      {detail.archived ? null : (
        <ListSection label="Tu participación">
          <ListRow icon="sign-out" label="Salir del grupo" tone="danger" onPress={() => show({ kind: "leave" })} />
        </ListSection>
      )}
      {sheet()}
    </View>
  );
}
