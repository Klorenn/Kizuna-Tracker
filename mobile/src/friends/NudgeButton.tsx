import { useState } from "react";
import { View } from "react-native";
import type { NudgeState } from "@/lib/nudge";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote } from "../ui";
import { useSynced } from "./parts";

/**
 * "Darle un empujón" on a friend's profile, only while they still have a habit you can see pending today. Once sent (the
 * server allows one per day, by their local day) it stays disabled.
 */
export function NudgeButton({ friendId, firstName, initial }: { friendId: string; firstName: string; initial: NudgeState }) {
  const [state, setState] = useSynced<NudgeState>(initial);
  const [told, setTold] = useState(false);
  const save = useAction();
  if (state === "none" && !save.error && !told) return null;
  const sent = state === "sent";
  const send = () =>
    void save.run(
      async () => {
        const r = await actions.social.nudgeFriend(friendId);
        // a refusal carries the state the button must show
        if (!r.ok && r.state) setState(r.state);
        return r;
      },
      { success: () => { setState("sent"); setTold(true); } },
    );
  return (
    <View style={{ gap: 8 }}>
      {state === "none" ? null : <Button variant="secondary" icon="hand-waving" label={sent ? "Ya le diste un empujón hoy" : save.pending ? "Enviando…" : "Darle un empujón"} disabled={sent} pending={save.pending} onPress={send} />}
      <FieldNote error={sent ? null : save.error} helper={told ? `Le avisamos a ${firstName}.` : null} />
    </View>
  );
}
