import { useState } from "react";
import { Pressable, View } from "react-native";
import { newStakeLine, stakeView, subRetoOptions } from "@/components/challenge-form-logic";
import { termsSummary, validateAddItemInput, validateChallengeInput, type OpenTerms } from "@/lib/challenge-form";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Segmented, Txt } from "../ui";
import { ExistingChallengeNotice } from "./ExistingChallengeNotice";
import { NoteBox, SelectField, Stepper, useGoTo } from "./parts";
import { StakeFields, type Stake } from "./StakeFields";

export type FriendOption = { id: string; name: string; username: string };
export type HabitOption = { id: string; name: string; icon: string; requiresPhoto: boolean };

function PersonRows({ label, value, options, onChange }: { label: string; value: string; options: FriendOption[]; onChange: (id: string) => void }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">{label}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 8 }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityLabel={o.username ? `${o.name}, @${o.username}` : o.name}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.id)}
              style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: on ? colors.accent : "transparent", backgroundColor: on ? colors.accentSoft : colors.field }}
            >
              <Txt numberOfLines={1} style={{ flex: 1 }}>{o.name}</Txt>
              {o.username ? <Txt v="small" color="muted">{`@${o.username}`}</Txt> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const Terms = ({ terms }: { terms: OpenTerms }) => <NoteBox>{termsSummary(terms).map((line) => <Txt key={line}>{line}</Txt>)}</NoteBox>;

export function ChallengeForm({ friends, habits, initialHabitId, habitLocked, initialRivalId = null, openTerms = {}, initialMode = "new", initialChallengeId = null }: {
  friends: FriendOption[];
  habits: HabitOption[];
  initialHabitId: string | null;
  habitLocked: boolean;
  /** From a friend's profile ("Retar"): preselected on Nuevo reto, still changeable. Never forces Sub-reto. */
  initialRivalId?: string | null;
  /** Terms of each open challenge, keyed by the other person. */
  openTerms?: Record<string, OpenTerms>;
  /** `?reto=` opens Sub-reto. Anything else starts on Nuevo reto. */
  initialMode?: "new" | "sub";
  initialChallengeId?: string | null;
}) {
  const goTo = useGoTo();
  const save = useAction();
  const [mode, setMode] = useState<"new" | "sub">(initialMode);
  const [rivalId, setRivalId] = useState(initialRivalId && friends.some((f) => f.id === initialRivalId) ? initialRivalId : "");
  const [subId, setSubId] = useState(initialChallengeId ?? "");
  const [habitId, setHabitId] = useState(initialHabitId ?? "");
  const [type, setType] = useState<"daily" | "weekly">("weekly");
  const opened = Object.values(openTerms).find((t) => t.id === initialChallengeId);
  const [target, setTarget] = useState(4);
  const [subTarget, setSubTarget] = useState(opened?.frequency.type === "weekly" ? opened.frequency.target : 4);
  const [weeks, setWeeks] = useState(4);
  const [stake, setStake] = useState<Stake>({ category: "money", fine: "", note: "" });
  // the server refused a second open challenge: stay on Nuevo reto and show the notice
  const [found, setFound] = useState<Record<string, string | null>>({});

  const subOptions = subRetoOptions(openTerms, friends);
  const sub = subOptions.find((o) => o.id === subId) ?? null;
  const adding = mode === "sub" && sub?.terms.canAdd === true;
  const rival = friends.find((f) => f.id === rivalId);
  // known up front from openTerms; a server "exists" answer (found) covers a race the screen did not know about
  const existing = !rivalId ? undefined : rivalId in found ? found[rivalId] : openTerms[rivalId]?.id;
  const taken = new Set(mode === "sub" ? (sub?.terms.takenHabitIds ?? []) : []);
  const habitChoices = habits.filter((h) => !taken.has(h.id));
  const chosenHabitId = taken.has(habitId) ? "" : habitId;
  const habit = habits.find((h) => h.id === chosenHabitId);
  const view = stakeView(stake.category, stake.fine, stake.note);
  const input = { rivalId, habitId, frequency: type === "daily" ? ({ type } as const) : ({ type, target } as const), weeks, ...view.fields };
  const valid = validateChallengeInput(input).ok;
  const addTarget = sub?.terms.frequency.type === "weekly" ? subTarget : null;
  const addValid = adding && sub !== null && validateAddItemInput({ challengeId: sub.terms.id, habitId: chosenHabitId, target: addTarget }, sub.terms.frequency.type).ok;
  const ready = mode === "sub" ? addValid : valid && existing === undefined;
  const who = rival?.name.split(" ")[0] ?? "tu amigo";
  const chooser = mode === "sub" ? sub?.friendName.split(" ")[0] || "Tu amigo" : (rival?.name.split(" ")[0] ?? "Tu amigo");

  function pickChallenge(id: string) {
    setSubId(id);
    const terms = subOptions.find((o) => o.id === id)?.terms;
    if (terms?.frequency.type === "weekly") setSubTarget(terms.frequency.target);
    if (terms?.takenHabitIds?.includes(habitId)) setHabitId("");
  }

  function submit() {
    if (mode === "sub") {
      if (adding && sub) void save.run(() => actions.retos.addChallengeItem({ challengeId: sub.terms.id, habitId, target: addTarget }), { success: () => goTo(`/retos/${sub.terms.id}`) });
      return;
    }
    void save.run(
      async () => {
        const r = await actions.retos.proposeChallenge(input);
        // not a plain refusal: the notice with the way into that challenge
        return !r.ok && r.code === "exists" ? { existing: r.existingId ?? null } : r;
      },
      { success: (r) => ("existing" in r ? setFound((f) => ({ ...f, [rivalId]: r.existing })) : goTo("/retos")) },
    );
  }

  const habitField = habitLocked && habit ? (
    <View style={{ gap: 8 }}>
      <Txt v="small">Hábito</Txt>
      <LockedHabit habit={habit} />
      <Txt v="small" color="muted">{adding ? "Viene de tu hábito." : "Viene de tu hábito. Tu amigo elige el suyo al aceptar."}</Txt>
    </View>
  ) : habitLocked ? null : habitChoices.length === 0 ? (
    <Txt>Tus hábitos visibles ya están en este reto.</Txt>
  ) : (
    <SelectField
      label="Tu hábito"
      placeholder="Elige un hábito"
      value={chosenHabitId}
      onChange={setHabitId}
      options={habitChoices.map((h) => ({ value: h.id, label: h.name + (h.requiresPhoto ? " · foto en vivo" : "") }))}
      helper={habit?.requiresPhoto ? "Tu amigo debe elegir un hábito con foto en vivo." : `${chooser} elige el suyo ${adding && sub?.terms.status === "active" ? "si acepta" : "al aceptar"}.`}
    />
  );

  return (
    <View style={{ gap: 20 }}>
      <Segmented label="Tipo de reto" value={mode} onChange={setMode} options={[{ value: "new", label: "Nuevo reto" }, { value: "sub", label: "Sub-reto" }]} />

      {mode === "new" ? (
        <>
          <PersonRows label="Amigo" value={rivalId} options={friends} onChange={setRivalId} />
          {rivalId ? null : <Txt v="small" color="muted">Elige a un amigo.</Txt>}
          {existing !== undefined ? (
            <ExistingChallengeNotice username={rival?.username ?? null} challengeId={existing} canAdd={openTerms[rivalId]?.id === existing && openTerms[rivalId]?.canAdd === true} />
          ) : (
            <>
              {habitField}
              <View style={{ gap: 8 }}>
                <Txt v="small">Frecuencia</Txt>
                <Segmented label="Frecuencia" value={type} onChange={setType} options={[{ value: "daily", label: "Diario" }, { value: "weekly", label: "Semanal" }]} />
                {type === "weekly" ? <Stepper label="Veces por semana" value={target} min={1} max={7} onChange={setTarget} /> : null}
                <Stepper label="Duración en semanas" value={weeks} min={1} max={52} onChange={setWeeks} />
              </View>
              <StakeFields
                stake={stake}
                onChange={setStake}
                fineLabel="Multa por falla (CLP)"
                finePlaceholder="2.500"
                fineHelper={(amount) => `Si no cumples, le debes ${amount} a ${who}.`}
                noteHelper={(preset) => (preset ? "Puedes cambiarlo. Se anota en el reto y no entra en Deudas." : "Se anota en el reto. No entra en Deudas.")}
              />
              <NoteBox icon="receipt">
                <Txt v="small">{`${newStakeLine(stake.category, view, type, target)} La app solo lo anota; no cobra ni paga.`}</Txt>
              </NoteBox>
            </>
          )}
        </>
      ) : (
        <>
          {subOptions.length === 0 ? (
            <Txt>Aún no tienes un reto abierto. Un sub-reto se suma a un reto que ya existe.</Txt>
          ) : (
            <PersonRows label="Reto" value={subId} options={subOptions} onChange={pickChallenge} />
          )}
          {sub && adding ? (
            <>
              {habitField}
              <View style={{ gap: 8 }}>
                <Txt v="small">Condiciones del reto</Txt>
                <Terms terms={sub.terms} />
                <Txt v="small" color="muted">{`El sub-reto usa las mismas semanas y ${sub.terms.fineAmount > 0 ? "la misma multa" : "la misma consecuencia"}. Si fallas cualquiera, cuenta como una sola falla del período.`}</Txt>
              </View>
              {sub.terms.frequency.type === "weekly" ? <Stepper label="Veces por semana" value={subTarget} min={1} max={7} onChange={setSubTarget} /> : null}
            </>
          ) : null}
          {sub && !sub.terms.canAdd ? (
            <View style={{ gap: 8 }}>
              <Terms terms={sub.terms} />
              <Txt v="small">Mientras el reto no esté aceptado, solo quien lo creó puede agregar sub-retos.</Txt>
            </View>
          ) : null}
          {!sub && subOptions.length > 0 ? <Txt v="small" color="muted">Elige un reto para ver el hábito y las condiciones.</Txt> : null}
        </>
      )}

      <FieldNote error={save.error} />
      <Button icon={ready ? "arrow-right" : undefined} label={mode === "sub" ? "Agregar sub-reto" : valid ? `Enviar reto a ${who}` : "Enviar reto"} disabled={!ready} pending={save.pending} onPress={submit} />
    </View>
  );
}

function LockedHabit({ habit }: { habit: HabitOption }) {
  const { colors, radius } = useTheme();
  return (
    <View accessible accessibilityLabel={`${habit.name}, bloqueado`} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.field }}>
      <PhosphorIcon name={habit.icon} color={colors.ink} />
      <Txt numberOfLines={1} style={{ flex: 1 }}>{habit.name + (habit.requiresPhoto ? " · foto en vivo" : "")}</Txt>
      <PhosphorIcon name="lock" size={16} color={colors.muted} />
    </View>
  );
}
