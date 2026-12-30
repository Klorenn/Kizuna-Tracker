import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { loadWeights } from "@/app/(app)/perfil/body-data";
import { RANGES, entryDateLabel, monthRowLabel, parseRange, rangeFrom } from "@/components/profile/body-view";
import { formatKg1, formatSignedKg1, monthlyWeightSummary, weightSeries } from "@/domain/body";
import { monthOf } from "@/domain/calendar";
import { localDate } from "@/domain/dates";
import { WeightLine } from "../charts";
import { useSaved, type Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { BodyEntryList } from "../profile/BodyEntryList";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, Chip, ChipRow, ListCard, Screen, SectionHeader, Txt } from "../ui";
import { SideNote } from "./parts";

const STEP = 20;

/** Every weigh-in of the person, newest first (private: only ever the owner's). The period is cut on the phone. */
export async function loadPeso(client: Client, userId: string) {
  const [me, loaded] = await Promise.all([loadMe(client, userId), loadWeights(client as never, userId, null)]);
  if (!loaded.ok) throw new Error("weights read failed");
  return { timezone: me.timezone, rows: loaded.rows };
}
type Data = Awaited<ReturnType<typeof loadPeso>>;

export function PesoScreen() {
  const { colors } = useTheme();
  const saved = useSaved(["resumen", "peso"], loadPeso);
  return (
    <Screen
      title="Peso"
      back="/resumen"
      saved={saved}
      actions={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 12 }}>
          <PhosphorIcon name="lock-simple" size={14} color={colors.muted} />
          <Txt v="section" color="muted">Solo tú</Txt>
        </View>
      }
    >
      {saved.data ? <Content data={saved.data} /> : null}
    </Screen>
  );
}

function Content({ data }: { data: Data }) {
  const { colors } = useTheme();
  const open = useOpen();
  const params = useLocalSearchParams<{ rango?: string }>();
  const [range, setRange] = useState(() => parseRange(params.rango));
  const [shown, setShown] = useState(STEP);
  const today = localDate(new Date(), data.timezone);
  const from = rangeFrom(range, today);
  const rows = from ? data.rows.filter((r) => r.date >= from) : data.rows;
  const asc = rows.map((r) => ({ date: r.date, kg: r.kg })).reverse();
  // the entry before the period, so its first month has something to compare with
  const before = data.rows[rows.length];
  const series = weightSeries(asc, from ?? "0000-01-01", today);
  const latest = rows[0];
  const delta = series.length >= 2 ? series[series.length - 1].kg - series[0].kg : null;
  const summary = monthlyWeightSummary(before ? [{ date: before.date, kg: before.kg }, ...asc] : asc, [...new Set(rows.map((r) => monthOf(r.date)))]);
  return (
    <>
      <ChipRow>
        {RANGES.map((r) => (
          <Chip
            key={r.value}
            label={r.label}
            selected={r.value === range}
            onPress={() => {
              setRange(r.value);
              setShown(STEP);
            }}
          />
        ))}
      </ChipRow>
      {!latest ? (
        <Card pad style={{ gap: 16 }}>
          <Txt color="muted">{range === "todo" ? "Aún no registras tu peso." : "No hay registros en este periodo."}</Txt>
          <Button label="Ir a Perfil" variant="secondary" small onPress={() => open("/perfil")} />
        </Card>
      ) : (
        <>
          <Card pad style={{ gap: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <Txt v="small" color="muted">{`Último registro · ${entryDateLabel(latest.date, today)}`}</Txt>
                <Txt v="mono" style={{ fontSize: 36, lineHeight: 42, letterSpacing: -0.72 }}>{formatKg1(latest.kg)}</Txt>
              </View>
              {delta !== null ? (
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Txt v="small" color="muted">En el periodo</Txt>
                  <Txt v="mono" style={{ fontSize: 17, lineHeight: 24 }}>{formatSignedKg1(delta)}</Txt>
                </View>
              ) : null}
            </View>
            <WeightLine data={series} today={today} />
          </Card>
          <View style={{ gap: 8 }}>
            <SectionHeader label="Por mes" />
            <ListCard>
              {summary.map((m) => (
                <View key={m.month} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
                  <Txt style={{ flex: 1 }}>{monthRowLabel(m.month)}</Txt>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    <Txt v="mono" style={{ fontSize: 17 }}>{m.last === null ? "-" : formatKg1(m.last)}</Txt>
                    <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{m.change === null ? "-" : formatSignedKg1(m.change)}</Txt>
                  </View>
                </View>
              ))}
            </ListCard>
          </View>
          <View style={{ gap: 8 }}>
            <SideNote label="Registros" note={String(rows.length)} muted />
            <Card>
              <BodyEntryList entries={rows.slice(0, shown)} today={today} />
              {shown < rows.length ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShown(shown + STEP)}
                  style={({ pressed }) => ({ minHeight: 52, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.field : "transparent" })}
                >
                  <Txt v="bodyMedium" color="accent">Ver más</Txt>
                </Pressable>
              ) : null}
            </Card>
          </View>
        </>
      )}
    </>
  );
}
