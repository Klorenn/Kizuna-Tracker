import { useState, type ReactNode } from "react";
import { Linking, Text, View } from "react-native";
import { LEGAL, linkParts, type LegalDoc } from "@/components/legal/legal-text";
import { env } from "../lib/env";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Screen, Sheet, TextButton, Txt } from "../ui";
import { useSession } from "./session";

/** Text of the running copy that opens something. */
export function Link({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  const { colors } = useTheme();
  return <Text accessibilityRole="link" onPress={onPress} style={{ color: colors.accent, textDecorationLine: "underline" }}>{children}</Text>;
}

/** Last-updated line and numbered sections. */
export function LegalBody({ doc }: { doc: LegalDoc }) {
  const open = useOpen();
  const { status } = useSession().state;
  const { updated, sections } = LEGAL[doc];
  // the account page lives behind the login here; its web copy does not
  const follow = (href: string) => (href.startsWith("/") && status === "signedIn" ? open(href) : void Linking.openURL(href.startsWith("/") ? env().apiUrl + href : href).catch(() => undefined));
  return (
    <View style={{ gap: 16 }}>
      <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{`Última actualización: ${updated}`}</Txt>
      {sections.map((s, i) => (
        <View key={s.title} style={{ gap: 8 }}>
          <Txt v="subtitle" accessibilityRole="header">{`${i + 1}. ${s.title}`}</Txt>
          {s.body.map((p) => (
            <Txt key={p} color="muted">{linkParts(p).map((x) => (typeof x === "string" ? x : <Link key={x.href} onPress={() => follow(x.href)}>{x.text}</Link>))}</Txt>
          ))}
        </View>
      ))}
    </View>
  );
}

/** /legal/terminos and /legal/privacidad, with or without a session. */
export function LegalScreen({ doc }: { doc: LegalDoc }) {
  const open = useOpen();
  const other = doc === "terminos" ? "privacidad" : "terminos";
  return (
    <Screen title={LEGAL[doc].title} back>
      <LegalBody doc={doc} />
      <TextButton label={doc === "terminos" ? "Ver la política de privacidad" : "Ver los términos de uso"} onPress={() => open(`/legal/${other}`, "replace")} />
    </Screen>
  );
}

/** "Al continuar aceptas los Términos… y la Política…": each document opens over the screen, so a half-filled form stays. */
export function LegalNote({ lead, center }: { lead: string; center?: boolean }) {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [shown, setShown] = useState<LegalDoc>("terminos"); // keeps the text while the sheet slides away
  const show = (d: LegalDoc) => { setShown(d); setDoc(d); };
  return (
    <>
      <Txt v="small" color="muted" center={center} style={{ lineHeight: 28 }}>
        {lead} <Link onPress={() => show("terminos")}>Términos de uso</Link> y la <Link onPress={() => show("privacidad")}>Política de privacidad</Link>.
      </Txt>
      <Sheet open={doc !== null} title={LEGAL[shown].title} onClose={() => setDoc(null)}><LegalBody doc={shown} /></Sheet>
    </>
  );
}
