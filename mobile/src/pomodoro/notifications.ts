import type * as Notifications from "expo-notifications";

type Api = Pick<
  typeof Notifications,
  "getPermissionsAsync" | "requestPermissionsAsync" | "setNotificationChannelAsync" | "scheduleNotificationAsync" | "cancelScheduledNotificationAsync"
>;

export type ScheduleInput = { at: number; habitId: string; title: string; body: string; silent?: boolean };

/**
 * The end of a phase as a local notification: it fires with the app in the background or killed (Doze can delay it by
 * minutes; the block still counts from its real end). Scheduling never asks for the permission: without it the id is null
 * and the timer works the same. On Android the sound belongs to the channel, so a muted timer has its own.
 */
export function createNotificationScheduler(api: Api) {
  const channel = async (silent = false): Promise<string> => {
    const id = silent ? "pomodoro-silent" : "pomodoro";
    await api.setNotificationChannelAsync(id, { name: silent ? "Pomodoro en silencio" : "Pomodoro", importance: 4 /* HIGH */, ...(silent ? { sound: null } : {}) });
    return id;
  };
  return {
    async schedule({ at, habitId, title, body, silent }: ScheduleInput): Promise<string | null> {
      try {
        if (!(await api.getPermissionsAsync()).granted) return null;
        const channelId = await channel(silent);
        return await api.scheduleNotificationAsync({
          content: { title, body, sound: !silent, data: { url: `/habitos/${habitId}/pomodoro` } },
          trigger: { type: "date", date: new Date(at), channelId } as never,
        });
      } catch {
        return null;
      }
    },
    async cancel(notificationId: string): Promise<void> {
      try {
        await api.cancelScheduledNotificationAsync(notificationId);
      } catch {
        // already fired or gone
      }
    },
    /** Whether "Avisarme al terminar" has something to ask. */
    async canAsk(): Promise<boolean> {
      const p = await api.getPermissionsAsync();
      return !p.granted && p.canAskAgain;
    },
    /** The system prompt, from that button only. Android 13 needs a channel first. */
    async ask(): Promise<void> {
      await channel();
      await api.requestPermissionsAsync();
    },
  };
}
