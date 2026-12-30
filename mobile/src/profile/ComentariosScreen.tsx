import { useState } from "react";
import { View } from "react-native";
import type { FeedbackKind } from "@/lib/feedback/feedback";
import { actions, form } from "../api/actions";
import { useAction } from "../api/use-action";
import { useSaved } from "../data/use-saved";
import { LoadFailed } from "../habits/LoadFailed";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, Input, Screen, SectionHeader, Segmented, Txt } from "../ui";
import { loadComentarios } from "./data";

const KINDS: { value: FeedbackKind; label: string }[] = [{ value: "bug", label: "Problema" }, { value: "idea", label: "Idea" }];
const date = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });
const MAX = 2000;

/** The form works even when the list of earlier reports cannot be read. */
export function ComentariosScreen() {
  const { colors } = useTheme();
  const sent = useSaved(["comentarios"], loadComentarios);
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [body, setBody] = useState("");
  const [answer, setAnswer] = useState<{ status: string; message?: string } | null>(null);
  const { run, pending, error } = useAction();
  const submit = () => {
    setAnswer(null);
    void run(() => actions.comentarios.submitFeedback({ status: "idle" }, form({ kind, body })), {
      success: (r) => {
        setAnswer(r);
        if (r.status === "ok") setBody("");
      },
    });
  };
  const refused = answer?.status === "error" ? answer.message : null;
  return (
    <Screen title="Reportar un problema o sugerir algo" back="/perfil/ajustes">
      <View style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Txt v="section" color="muted">Tipo</Txt>
          <Segmented label="Tipo" options={KINDS} value={kind} onChange={setKind} />
        </View>
        <Input label="Cuéntanos" multiline maxLength={MAX} value={body} onChangeText={setBody} helper={<Txt v="small" color="muted" style={{ textAlign: "right" }}>{`${body.length}/${MAX}`}</Txt>} />
        {answer?.status === "ok" ? <Txt v="small" accessibilityLiveRegion="polite">{answer.message}</Txt> : null}
        <FieldNote error={error ?? refused} />
        <Button label={pending ? "Enviando…" : "Enviar"} pending={pending} onPress={submit} />
      </View>
      <View style={{ gap: 8 }}>
        <SectionHeader label="Tus envíos" />
        {!sent.data ? (
          sent.failed ? <LoadFailed onRetry={() => void sent.refresh()} /> : null
        ) : sent.data.length === 0 ? (
          <Txt v="small" color="muted">Todavía no enviaste nada.</Txt>
        ) : (
          sent.data.map((f) => (
            <Card key={f.id} style={{ gap: 8, padding: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Txt v="small" color="muted" style={{ flex: 1 }}>{`${f.kind} · ${date.format(new Date(f.at))}`}</Txt>
                <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, backgroundColor: colors.field }}><Txt v="small">{f.status}</Txt></View>
              </View>
              <Txt>{f.body}</Txt>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}
