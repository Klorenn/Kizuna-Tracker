import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import type { Saved } from "../data/use-saved";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, EmptyState, FieldNote, PickerField, ProgressBar, Sheet, Txt } from "../ui";
import { useLogAction } from "./use-log-action";

export const shortDate = (d: string) => format(new Date(`${d}T12:00:00`), "d MMM yyyy", { locale: es });

export type LibraryRow = { id: string; title: string; hint: string; value: string | null; monoValue?: boolean; percent?: number | null };
type Section = { label: string; empty: string; rows: LibraryRow[] };

/** The two lists of "Libros" and "Series y películas" (open, finished), with the button for a new one at the end. */
export function Library({ saved, icon, sections, blank, newLabel, onOpen, onNew }: {
  saved: Pick<Saved<unknown>, "refresh">; icon: string; sections: Section[]; blank: { title: string; body: string }; newLabel: string; onOpen: (id: string) => void; onNew: () => void;
}) {
  const { colors, radius } = useTheme();
  const [pulling, setPulling] = useState(false);
  const none = sections.every((s) => s.rows.length === 0);
  const refresh = async () => {
    setPulling(true);
    await saved.refresh().finally(() => setPulling(false));
  };
  return (
    <SectionList<LibraryRow, Section>
      sections={none ? [] : sections.map((s) => ({ ...s, data: s.rows }))}
      keyExtractor={(r) => r.id}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
      ListEmptyComponent={
        <Card>
          <EmptyState title={blank.title} body={blank.body} action={<Button small icon="plus" label={newLabel} style={{ alignSelf: "center" }} onPress={onNew} />} />
        </Card>
      }
      renderSectionHeader={({ section }) => <Txt v="section" color="muted" accessibilityRole="header" style={{ marginBottom: 8 }}>{section.label}</Txt>}
      renderSectionFooter={({ section }) => <View style={{ marginBottom: 24 }}>{section.rows.length === 0 ? <Txt v="small" color="muted">{section.empty}</Txt> : null}</View>}
      ListFooterComponent={none ? undefined : <Button variant="secondary" icon="plus" label={newLabel} onPress={onNew} />}
      renderItem={({ item, index, section }) => {
        const last = index === section.rows.length - 1;
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => ({
              gap: 8,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderWidth: 1,
              borderTopWidth: index === 0 ? 1 : 0,
              borderColor: colors.line,
              borderTopLeftRadius: index === 0 ? radius.lg : 0,
              borderTopRightRadius: index === 0 ? radius.lg : 0,
              borderBottomLeftRadius: last ? radius.lg : 0,
              borderBottomRightRadius: last ? radius.lg : 0,
              backgroundColor: pressed ? colors.field : colors.surface,
            })}
          >
            <View style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <PhosphorIcon name={icon} color={colors.ink} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt numberOfLines={1}>{item.title}</Txt>
                <Txt v="small" color="muted" numberOfLines={1}>{item.hint}</Txt>
              </View>
              {item.value ? <Txt v={item.monoValue ? "mono" : "small"} color="muted">{item.value}</Txt> : null}
            </View>
            {item.percent != null ? <ProgressBar height={4} value={item.percent} label={`Progreso de ${item.title}`} /> : null}
          </Pressable>
        );
      }}
    />
  );
}

/** "Marcar terminado/a": the day it was finished, never in the future. */
export function FinishSheet({ heading, name, dateLabel, today, onSave, onClose, onDone }: {
  heading: string; name: string; dateLabel: string; today: string; onSave: (date: string) => Promise<{ ok: true } | { ok: false; error: string }>; onClose: () => void; onDone: (message: string) => void;
}) {
  const [date, setDate] = useState(today);
  const save = useLogAction();
  const submit = () => (date > today ? save.setError("La fecha no puede ser futura.") : void save.run(() => onSave(date), { success: () => onDone(`Terminaste ${name}`) }));
  return (
    <Sheet open title={heading} onClose={onClose}>
      <Txt color="muted">{name}</Txt>
      <PickerField mode="date" label={dateLabel} value={date} max={today} format={shortDate} onChange={setDate} />
      <FieldNote error={save.error} />
      <Button label={heading} pending={save.pending} onPress={submit} />
    </Sheet>
  );
}
