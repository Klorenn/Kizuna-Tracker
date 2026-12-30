import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { applyReaction, REACTIONS, reactionsLabel, reactorsLine, settleReaction, type ReactionEmoji, type ReactionSummary, type ReactionSync } from "@/lib/reactions";
import { ActionError, actions, NEEDS_NET } from "../api/actions";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, Txt } from "../ui";

const RETRY = "No pudimos guardar tu reacción. Inténtalo de nuevo.";

/**
 * The four fixed reactions under a friend's check-in. One per viewer: tapping another switches it, tapping yours again
 * removes it. The count moves at once and only the latest tap's result counts; when it fails the bar goes back to the last
 * reaction the server confirmed. Without network nothing moves and it says so.
 */
export function ReactionBar({ checkinId, initial }: { checkinId: string; initial: ReactionSummary }) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const [summary, setSummary] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const sync = useRef<ReactionSync>({ seq: 0, confirmed: initial.mine });
  const flying = useRef(0);

  // a fresh read wins over the state this bar started with, except over a tap still on its way
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    if (flying.current === 0) {
      setSummary(initial);
      sync.current = { ...sync.current, confirmed: initial.mine };
    }
  }

  async function pick(emoji: ReactionEmoji) {
    if (!onlineManager.isOnline()) return setError(NEEDS_NET);
    const next = summary.mine === emoji ? null : emoji;
    const seq = sync.current.seq + 1;
    sync.current = { ...sync.current, seq };
    setSummary(applyReaction(summary, next));
    setError(null);
    flying.current++;
    const r = await actions.social.reactToCheckin(checkinId, next).catch((e: unknown) => ({ ok: false as const, error: e instanceof ActionError ? e.message : RETRY }));
    flying.current--;
    const settled = settleReaction(sync.current, seq, r);
    sync.current = settled.sync;
    const { show } = settled;
    if (show !== undefined) setSummary((s) => (s.mine === show ? s : applyReaction(s, show)));
    if (settled.failed) setError((!r.ok && r.error) || RETRY);
    // the saved screens are read again when they are next opened, not on every tap
    if (r.ok) void client.invalidateQueries({ refetchType: "none", predicate: (q) => q.queryKey[1] === "actividad" || q.queryKey[1] === "persona" });
  }

  const line = reactorsLine(summary);
  return (
    <View style={{ gap: 4 }}>
      <View accessibilityLabel="Reacciones" style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginLeft: -6 }}>
        {REACTIONS.map((emoji) => {
          const count = summary.counts.find((c) => c.emoji === emoji);
          const on = summary.mine === emoji;
          return (
            <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Reaccionar con ${emoji}${count ? `. ${reactionsLabel(count)}` : ""}`} accessibilityState={{ selected: on }} onPress={() => void pick(emoji)} style={{ minWidth: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              {({ pressed }) => (
                <View style={{ height: 32, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: on ? colors.accent : "transparent", backgroundColor: on ? colors.accentSoft : count || pressed ? colors.field : "transparent" }}>
                  <Txt>{emoji}</Txt>
                  {count ? <Txt v="monoSmall">{count.count}</Txt> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {line ? <Txt v="small" color="muted">{line}</Txt> : null}
      <FieldNote error={error} />
    </View>
  );
}
