import { useSyncExternalStore, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { formatReadout, pomodoroView, type PomodoroState } from "@/domain/pomodoro";
import { loadPrefs } from "@/lib/pomodoro-core";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, TextButton, Txt } from "../ui";
import { useHeartbeat, useNow } from "./use-pomodoro";
import { engineFor, storageFor, storedHabitIds, subscribeTimers, timersVersion } from "./wiring";

const MODE_TITLE = { pomodoro: "Pomodoro en curso", timer: "Temporizador", stopwatch: "Cronómetro" } as const;

/**
 * Hoy's strip of the timers running on this phone, the blocks still waiting for the server and what it refused. While it
 * is mounted it settles and sends them. `habits` are ALL the active `time` habits: blocks of any other one are stuck and
 * can only be discarded. Renders nothing when there is nothing to say. `timeZone` is unused: the server decides the day.
 */
export function PomodoroBanner({ userId, habits }: { userId: string; timeZone: string; habits: { id: string; name: string }[] }) {
  const { colors, radius } = useTheme();
  const open = useOpen();
  useSyncExternalStore(subscribeTimers, timersVersion);
  const names = new Map(habits.map((h) => [h.id, h.name]));
  const engines = storedHabitIds(userId).map((id) => engineFor(userId, id, names.get(id)));
  useHeartbeat(engines.filter((e) => names.has(e.habitId)));

  const messages = [...new Set(engines.flatMap((e) => e.get().lines))];
  const rows = engines.filter((e) => {
    const { s } = e.get();
    return s.pending.length > 0 || (names.has(e.habitId) && s.phase !== "idle" && s.phase !== "done");
  });
  if (rows.length === 0 && messages.length === 0) return null;

  const box = { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface } as const;
  const warning: ReactNode = <PhosphorIcon name="warning" color={colors.alert} />;
  return (
    <View style={{ gap: 8 }}>
      {messages.map((m) => (
        <View key={m} accessibilityLiveRegion="polite" style={[box, { paddingRight: 4, paddingVertical: 4 }]}>
          {warning}
          <Txt v="small" style={{ flex: 1 }}>{m}</Txt>
          <IconButton icon="x" label="Cerrar aviso" onPress={() => engines.forEach((e) => e.dismiss(m))} />
        </View>
      ))}
      {rows.map((e) => {
        const { s } = e.get();
        const n = s.pending.length;
        const name = names.get(e.habitId);
        if (name === undefined)
          return (
            <View key={e.habitId} style={box}>
              {warning}
              <Txt v="small" style={{ flex: 1 }}>
                {`${loadPrefs(e.habitId, storageFor(userId)).habitName || "un hábito"}: ${n === 1 ? "un bloque ya no se puede sumar" : `${n} bloques ya no se pueden sumar`}, porque el hábito ya no lleva tiempo.`}
              </Txt>
              <TextButton label="Descartar" onPress={e.discard} />
            </View>
          );
        const resting = s.phase === "idle" || s.phase === "done";
        return (
          <Pressable key={e.habitId} accessibilityRole="button" onPress={() => open(`/habitos/${e.habitId}/pomodoro`)} style={({ pressed }) => [box, { backgroundColor: colors.accentSoft, opacity: pressed ? 0.7 : 1 }]}>
            <PhosphorIcon name="timer" color={colors.accent} />
            <Txt v="small" numberOfLines={1} style={{ flex: 1 }}>
              {resting ? `Pendiente de sumar · ${name}` : `${MODE_TITLE[s.mode]} · ${name}${n > 0 ? " · Pendiente de sumar" : ""}`}
            </Txt>
            {s.phase === "ready" ? <Txt v="small">Listo</Txt> : resting ? null : <BannerClock state={s} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Only this redraws every second. */
function BannerClock({ state }: { state: PomodoroState }) {
  const v = pomodoroView(state, useNow(state.pausedAt === null, 1000));
  return <Txt v="mono">{formatReadout(v.displayMs, v.direction)}</Txt>;
}
