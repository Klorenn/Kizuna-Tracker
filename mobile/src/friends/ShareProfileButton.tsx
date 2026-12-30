import { setStringAsync } from "expo-clipboard";
import { Share } from "react-native";
import { profileShareUrl } from "@/lib/public-profile";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { env } from "../lib/env";
import { Button, FieldNote, ListRow, useToast } from "../ui";

type Props =
  | { kind: "invite"; label?: string; variant?: "button" | "row" }
  | { kind: "profile"; url: string; label?: string; icon?: "link" | "share"; variant?: "button" | "row" };

/** The public link of a profile, for `kind="profile"`. */
export const profileUrl = (username: string) => profileShareUrl(env().apiUrl, username);

/** Opens the system share sheet with the link; if it cannot open, the link goes to the clipboard. */
export function useShareLink(): (url: string, title: string) => Promise<void> {
  const toast = useToast();
  return async (url, title) => {
    try {
      await Share.share({ title, message: url }, { dialogTitle: title });
    } catch {
      const copied = await setStringAsync(url).catch(() => false);
      toast(copied ? "Link copiado" : "No pudimos copiar el link. Inténtalo de nuevo.");
    }
  };
}

/** Shares an invite link (the live one, or a new one, asked for on the tap) or a profile link. */
export function ShareProfileButton(props: Props) {
  const share = useShareLink();
  const invite = useAction();
  const isInvite = props.kind === "invite";
  const onPress = () =>
    props.kind === "profile"
      ? void share(props.url, "Mi perfil en Kizuna")
      : void invite.run(() => actions.amigos.createInvite(), { refresh: false, success: (r) => void share(r.url, "Únete a Kizuna") });
  const icon = props.kind === "profile" && props.icon === "link" ? "link-simple" : "share-network";
  const label = props.label ?? (isInvite ? "Invitar con un link" : "Compartir perfil");
  const hint = isInvite ? "Envía un link para que se una a Kizuna" : "Envía tu link o cópialo";
  return (
    <>
      {props.variant === "row" ? <ListRow icon={icon} label={label} hint={hint} disabled={invite.pending} onPress={onPress} /> : <Button variant="secondary" icon={icon} label={label} pending={invite.pending} onPress={onPress} />}
      <FieldNote error={invite.error} />
    </>
  );
}
