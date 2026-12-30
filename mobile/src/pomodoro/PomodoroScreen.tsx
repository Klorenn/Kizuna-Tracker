import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { localDate } from "@/domain/dates";
import {
  formatReadout,
  measureStatusLines,
  POMODORO_PRESETS,
  pomodoroView,
  STOPWATCH_BLOCK_MIN,
  STOPWATCH_CAP_MIN,
  TIMER_CHIPS,
  validatePomodoroConfig,
  type PomodoroConfig,
  type PomodoroState,
  type TimerMode,
} from "@/domain/pomodoro";
import { formatDuration } from "@/domain/time";
import { configFor, loadPrefs, savePrefs, type PomodoroPrefs, type PomodoroPresetKey } from "@/lib/pomodoro-core";
import {
  LOCKED_HINT,
  MODE_OPTIONS,
  PAUSED_NOTE,
  phaseLabel,
  pomodoroStatusLine,
  RANGE_MESSAGE,
  STORAGE_PROBLEM,
  topicLabel,
  TOPIC_MAX_MESSAGE,
  WAITING_NOTE,
} from "@/lib/pomodoro-copy";
import { useSession } from "../auth/session";
import { Cat } from "../components/Cat";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Checkbox, Chip, ChipRow, EmptyState, FieldNote, IconButton, Input, Screen, Segmented, Txt } from "../ui";
import { loadTimerHabit } from "./data";
import { useHeartbeat, useNow } from "./use-pomodoro";
import { engineFor, notifications, storageFor } from "./wiring";

const MIN_MS = 60_000;
const KEEP_AWAKE = "pomodoro";
/** Whole minutes typed by hand; NaN when it is anything else. */
const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/** "Medir tiempo" of one `time` habit: Pomodoro rounds, a countdown or a stopwatch, one at a time. */
export function PomodoroScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSession().session?.user.id ?? "";
  const me = useViewer();
  const habit = useSaved(["pomodoro", id], (client, uid) => loadTimerHabit(client, uid, id));
  const h = habit.data;
  return (
    <Screen title={h ? `Medir tiempo · ${h.name}` : "Medir tiempo"} back={`/habitos/${id}`} saved={[habit, me]}>
      {h === null ? <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." /> : null}
      {h && me.data && userId ? (
        <Timer
          key={h.id}
          userId={userId}
          habitId={h.id}
          habitName={h.name}
          preset={h.preset}
          read={{ minutes: h.minutes, day: h.day, at: habit.savedAt ?? 0 }}
          timeZone={me.data.timezone}
        />
      ) : null}
    </Screen>
  );
}

type TimerProps = { userId: string; habitId: string; habitName: string; preset: string | null; read: { minutes: number; day: string; at: number }; timeZone: string };

function Timer({ userId, habitId, habitName, preset, read, timeZone }: TimerProps) {
  const router = useRouter();
  const open = useOpen();
  const { colors } = useTheme();
  const storage = storageFor(userId);
  const engine = engineFor(userId, habitId, habitName);
  const { s, session, lines, total, problem } = useSyncExternalStore(engine.subscribe, engine.get);
  useHeartbeat([engine]);
  const [prefs, setPrefs] = useState<PomodoroPrefs>(() => ({ ...loadPrefs(habitId, storage), habitName }));
  const [fresh, setFresh] = useState(0);
  /** The custom minutes of the timer are out of range: "Empezar" waits for a valid value. */
  const [rangeError, setRangeError] = useState(false);

  const mode = s.mode;
  const measuring = mode !== "pomodoro";
  const running = s.phase === "focus" || s.phase === "break";
  const paused = s.pausedAt !== null;
  useKeepAwake(running && !paused);

  // today's total: the read, or the server's answer to a block sent after it
  const day = (t: number) => localDate(new Date(t), timeZone);
  const now = Date.now();
  const today = total && total.at > read.at && day(total.at) === day(now) ? total.minutes : read.day === day(now) ? read.minutes : 0;

  function update(next: PomodoroPrefs) {
    setPrefs(next);
    savePrefs(habitId, next, storage);
  }
  // it opens on the last mode used; a timer that is running or finished wins
  useEffect(() => {
    const cur = engine.get().s;
    if (cur.mode !== prefs.mode) {
      if (cur.phase === "idle") engine.setMode(prefs.mode, configFor(prefs.mode, prefs));
      else update({ ...prefs, mode: cur.mode });
    }
    return () => engine.dismiss(); // read here: Hoy does not repeat them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  const renew = () => { setRangeError(false); setFresh((n) => n + 1); };
  function chooseMode(next: TimerMode) {
    if (next === mode || locked) return;
    engine.dismiss();
    renew();
    update({ ...prefs, mode: next });
    engine.setMode(next, configFor(next, prefs));
  }
  function begin(patch: Partial<PomodoroPrefs>) {
    update({ ...prefs, ...patch, habitName });
    engine.dismiss();
    if (patch.config) engine.configure(patch.config, "pomodoro");
    engine.start();
  }

  const locked = running || s.phase === "ready";
  const badMinutes = rangeError && s.phase === "idle" && mode === "timer";
  const status = measuring ? measureStatusLines(s, habitName) : [pomodoroStatusLine(s, session, habitName)];
  const pause = paused ? <Button label="Reanudar" icon="play" onPress={engine.resume} style={half} /> : <Button label="Pausar" icon="pause" onPress={engine.pause} style={half} />;
  const finish = (label = "Terminar") => <Button label={label} variant="secondary" onPress={engine.finish} style={half} />;

  return (
    <View style={{ gap: 16 }}>
      <View>
        <Segmented label="Modo" options={MODE_OPTIONS} value={mode} onChange={chooseMode} />
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt v="small" color="muted" style={{ flex: 1 }}>{locked ? LOCKED_HINT : ""}</Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Silenciar avisos"
            accessibilityState={{ selected: prefs.muted }}
            onPress={() => { update({ ...prefs, muted: !prefs.muted }); engine.replan(); }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <PhosphorIcon name={prefs.muted ? "speaker-slash" : "speaker-high"} color={colors.ink} />
          </Pressable>
        </View>
      </View>

      {measuring ? (
        <View style={{ alignItems: "center", gap: 16 }}>
          {/* fixed height: the picker, the hint and the cat share it, so the readout below never moves */}
          <View style={{ minHeight: 160, alignSelf: "stretch", alignItems: "center", gap: 12, justifyContent: s.phase === "idle" ? "flex-start" : "center" }}>
            {s.phase !== "idle" ? (
              <>
                <Txt v="section" color="muted">{s.phase === "done" ? "Terminado" : mode === "timer" ? "Temporizador" : "Cronómetro"}</Txt>
                <Cat accent={colors.cat} size={96} asset={s.phase === "done" ? "sleep" : "code"} />
              </>
            ) : mode === "timer" ? (
              <TimerPicker
                key={fresh}
                minutes={prefs.timerMin}
                onInvalid={setRangeError}
                onPick={(min) => { update({ ...prefs, timerMin: min }); engine.configure({ ...prefs.config, focusMin: min }, "timer"); }}
              />
            ) : (
              <Txt v="small" color="muted" center style={{ paddingTop: 8 }}>
                {`Cuenta hacia arriba hasta que termines. Cada ${STOPWATCH_BLOCK_MIN} minutos se guarda un bloque y se detiene a las ${STOPWATCH_CAP_MIN / 60} horas.`}
              </Txt>
            )}
          </View>
          {s.phase === "done" ? <ClockFace fraction={1} readout={formatDuration(session.minutes)} size={30} /> : <Clock state={s} />}
        </View>
      ) : s.phase === "idle" ? (
        <IdlePanel key={fresh} prefs={prefs} preset={preset} today={today} onStart={begin} />
      ) : (
        <View style={{ alignItems: "center", gap: 16 }}>
          <Txt v="section" color="muted">{phaseLabel(s)}</Txt>
          <Cat accent={colors.cat} size={96} asset={s.phase === "focus" ? "code" : "sleep"} />
          {running ? <Clock state={s} /> : null}
        </View>
      )}

      <View accessibilityLiveRegion="polite" style={{ minHeight: 20, alignItems: "center", gap: 4 }}>
        {[paused ? PAUSED_NOTE : null, ...status].map((l) => (l ? <Txt key={l} v="small" center>{l}</Txt> : null))}
        {s.pending.length > 0 && s.phase !== "break" && !measuring ? <Txt v="small" color="muted">{WAITING_NOTE}</Txt> : null}
        {problem ? <FieldNote error={STORAGE_PROBLEM} /> : null}
        {badMinutes || lines.length > 0 ? <FieldNote error={badMinutes ? RANGE_MESSAGE : lines.join(" ")} /> : null}
      </View>

      {measuring && s.phase === "idle" ? <MeasureStart key={fresh} prefs={prefs} preset={preset} today={today} onStart={(topic) => { if (!rangeError) begin({ topic }); }} /> : null}
      {measuring && running ? <View style={pair}>{pause}{finish()}</View> : null}
      {!measuring && running ? (
        <View style={{ gap: 12 }}>
          <View style={pair}>
            {pause}
            <Button label={s.phase === "focus" ? "Saltar" : "Saltar descanso"} icon="skip-forward" variant="secondary" onPress={engine.skip} style={half} />
          </View>
          <Button label={s.phase === "focus" ? "Terminar ahora" : "Terminar"} variant="ghost" onPress={engine.finish} />
        </View>
      ) : null}
      {s.phase === "ready" ? <View style={pair}><Button label="Siguiente ronda" onPress={engine.start} style={half} />{finish()}</View> : null}
      {s.phase === "done" ? (
        <>
          {today > 0 ? <Today minutes={today} topic={prefs.topic.trim()} /> : null}
          <View style={pair}>
            <Button label="Otra sesión" variant="secondary" onPress={() => { engine.reset(); renew(); }} style={half} />
            {/* dismissTo: Hoy is already under this screen */}
            <Button label="Volver a Hoy" onPress={() => router.dismissTo("/")} style={half} />
          </View>
        </>
      ) : null}

      <AskNotifications onAsked={engine.replan} />

      {locked ? (
        <Txt v="small" color="muted" center>
          {"Los minutos se suman a "}
          <Txt v="small" color="accent" accessibilityRole="link" onPress={() => open(`/habitos/${habitId}/tiempo`)} style={{ textDecorationLine: "underline" }}>tu tiempo de hoy</Txt>
          {measuring ? (mode === "timer" ? " al terminar." : " al terminar y cada 90 minutos.") : " al terminar cada foco."}
        </Txt>
      ) : null}
    </View>
  );
}

const pair = { flexDirection: "row", gap: 12 } as const;
const half = { flex: 1 } as const;

/** The phone stays on while the clock runs and this screen is the one in front. */
function useKeepAwake(active: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      activateKeepAwakeAsync(KEEP_AWAKE).catch(() => undefined);
      return () => void deactivateKeepAwake(KEEP_AWAKE).catch(() => undefined);
    }, [active]),
  );
}

/** "Avisarme al terminar", only while the permission is undecided. */
function AskNotifications({ onAsked }: { onAsked: () => void }) {
  const [offer, setOffer] = useState(false);
  const check = useCallback(() => void notifications.canAsk().then(setOffer, () => undefined), []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [check]);
  if (!offer) return null;
  return (
    <Button
      label="Avisarme al terminar"
      icon="bell"
      variant="ghost"
      onPress={async () => {
        await notifications.ask().catch(() => undefined);
        onAsked();
        check();
      }}
    />
  );
}

/** The only part that redraws every 250 ms: readout and ring. */
function Clock({ state: s }: { state: PomodoroState }) {
  const v = pomodoroView(s, useNow((s.phase === "focus" || s.phase === "break") && s.pausedAt === null));
  const block = STOPWATCH_BLOCK_MIN * MIN_MS;
  const duration = s.mode === "stopwatch" ? block : (s.phase === "break" ? s.config.breakMin : s.config.focusMin) * MIN_MS;
  const into = s.mode === "stopwatch" ? v.elapsedMs % block : v.elapsedMs;
  const readout = formatReadout(v.displayMs, v.direction);
  return <ClockFace fraction={duration > 0 ? Math.min(1, Math.max(0, into / duration)) : 0} readout={readout} size={readout.length > 5 ? 48 : 60} />;
}

/** The ring and the big figure. */
function ClockFace({ fraction, readout, size }: { fraction: number; readout: string; size: number }) {
  const { colors } = useTheme();
  const c = 2 * Math.PI * 100;
  const ring = { cx: 112, cy: 112, r: 100, fill: "none", strokeWidth: 8 } as const;
  return (
    <View style={{ width: 240, height: 240, alignItems: "center", justifyContent: "center" }}>
      <Svg width={240} height={240} viewBox="0 0 224 224" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle {...ring} stroke={colors.field} />
        {fraction > 0 ? <Circle {...ring} stroke={colors.accent} strokeLinecap="round" strokeDasharray={`${c}`} strokeDashoffset={c * (1 - fraction)} /> : null}
      </Svg>
      <Txt v="mono" accessibilityRole="timer" maxFontSizeMultiplier={1.1} style={{ fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * 0.025 }}>{readout}</Txt>
    </View>
  );
}

function TimerPicker({ minutes, onPick, onInvalid }: { minutes: number; onPick: (min: number) => void; onInvalid: (invalid: boolean) => void }) {
  const [custom, setCustom] = useState(!(TIMER_CHIPS as readonly number[]).includes(minutes));
  const [text, setText] = useState(String(minutes));
  const n = whole(text);
  const type = (value: string) => {
    setText(value);
    const ok = whole(value) >= 1 && whole(value) <= 90;
    onInvalid(!ok);
    if (ok) onPick(whole(value));
  };
  return (
    <View style={{ alignSelf: "stretch", gap: 8 }}>
      <Txt v="section" color="muted">Minutos</Txt>
      <ChipRow>
        {TIMER_CHIPS.map((m) => <Chip key={m} label={String(m)} selected={!custom && minutes === m} onPress={() => { setCustom(false); type(String(m)); }} />)}
        <Chip label="Otro" selected={custom} onPress={() => { setCustom(true); setText(String(minutes)); }} />
      </ChipRow>
      {custom ? <Input label="Minutos (1 a 90)" keyboardType="number-pad" mono value={text} invalid={!(n >= 1 && n <= 90)} onChangeText={type} /> : null}
    </View>
  );
}

function Today({ minutes, topic = "" }: { minutes: number; topic?: string }) {
  return (
    <Txt center={topic !== ""}>
      {"Hoy: "}
      <Txt v="mono" style={{ fontSize: 15 }}>{formatDuration(minutes)}</Txt>
      {topic ? ` · ${topic}` : ""}
    </Txt>
  );
}

const TopicInput = ({ preset, value, onChange }: { preset: string | null; value: string; onChange: (v: string) => void }) => (
  <Input label={topicLabel(preset)} value={value} maxLength={60} autoComplete="off" onChangeText={onChange} />
);

/** Timer and stopwatch idle, below the readout: the topic, today's total and "Empezar". */
function MeasureStart({ prefs, preset, today, onStart }: { prefs: PomodoroPrefs; preset: string | null; today: number; onStart: (topic: string) => void }) {
  const [topic, setTopic] = useState(prefs.topic);
  return (
    <View style={{ gap: 16 }}>
      <TopicInput preset={preset} value={topic} onChange={setTopic} />
      {today > 0 ? <Today minutes={today} /> : null}
      <Button label="Empezar" onPress={() => onStart(topic)} />
    </View>
  );
}

function IdlePanel({ prefs, preset, today, onStart }: { prefs: PomodoroPrefs; preset: string | null; today: number; onStart: (p: { config: PomodoroConfig; preset: PomodoroPresetKey; topic: string }) => void }) {
  const [key, setKey] = useState<PomodoroPresetKey>(prefs.preset);
  const [focusMin, setFocusMin] = useState(String(prefs.config.focusMin));
  const [breakMin, setBreakMin] = useState(String(prefs.config.breakMin));
  const [cycles, setCycles] = useState(prefs.config.cycles ?? 4);
  const [unlimited, setUnlimited] = useState(prefs.config.cycles === null);
  const [topic, setTopic] = useState(prefs.topic);
  const [error, setError] = useState<string | null>(null);

  function begin() {
    const config: PomodoroConfig = { focusMin: whole(focusMin), breakMin: whole(breakMin), cycles: unlimited ? null : cycles };
    const valid = validatePomodoroConfig(config);
    if (!valid.ok) return setError(valid.error);
    if (topic.length > 60) return setError(TOPIC_MAX_MESSAGE);
    onStart({ config, preset: key, topic });
  }

  return (
    <View style={{ gap: 16 }}>
      <ChipRow>
        {POMODORO_PRESETS.map((p) => (
          <Chip key={p.key} label={`${p.focusMin}/${p.breakMin}`} selected={key === p.key} onPress={() => { setKey(p.key); setError(null); setFocusMin(String(p.focusMin)); setBreakMin(String(p.breakMin)); }} />
        ))}
        <Chip label="Personalizado" selected={key === "custom"} onPress={() => { setKey("custom"); setError(null); }} />
      </ChipRow>
      {key === "custom" ? (
        <View style={pair}>
          <View style={half}><Input label="Foco (min)" keyboardType="number-pad" mono value={focusMin} onChangeText={setFocusMin} /></View>
          <View style={half}><Input label="Descanso (min)" keyboardType="number-pad" mono value={breakMin} onChangeText={setBreakMin} /></View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Txt v="small" style={{ flex: 1 }}>Rondas</Txt>
        <IconButton icon="minus" label="Menos rondas" disabled={unlimited || cycles <= 1} onPress={() => setCycles((n) => Math.max(1, n - 1))} />
        <Txt v="mono" center accessibilityLiveRegion="polite" style={{ width: 40, fontSize: 15 }}>{unlimited ? "∞" : cycles}</Txt>
        <IconButton icon="plus" label="Más rondas" disabled={unlimited || cycles >= 12} onPress={() => setCycles((n) => Math.min(12, n + 1))} />
      </View>
      <Checkbox label="Sin límite" checked={unlimited} onChange={setUnlimited} />
      <TopicInput preset={preset} value={topic} onChange={setTopic} />
      {today > 0 ? <Today minutes={today} /> : null}
      <FieldNote error={error} />
      <Button label="Empezar foco" onPress={begin} />
    </View>
  );
}
