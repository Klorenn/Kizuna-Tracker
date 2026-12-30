import { createNotificationScheduler } from "./notifications";

const make = (perm: { granted: boolean; canAskAgain: boolean }, requested = { granted: true }) => {
  const api = {
    getPermissionsAsync: jest.fn().mockResolvedValue(perm),
    requestPermissionsAsync: jest.fn().mockResolvedValue(requested),
    setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
    scheduleNotificationAsync: jest.fn().mockResolvedValue("id-1"),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  };
  return { api, scheduler: createNotificationScheduler(api as never) };
};

describe("notification scheduler", () => {
  it("schedules a date trigger on the pomodoro channel whose tap opens the pomodoro screen", async () => {
    const { api, scheduler } = make({ granted: true, canAskAgain: true });
    const at = Date.UTC(2026, 10, 25, 15, 25);
    await expect(scheduler.schedule({ at, habitId: "ht", title: "Terminó el foco", body: "25 min de foco en Estudio." })).resolves.toBe("id-1");
    expect(api.setNotificationChannelAsync).toHaveBeenCalledWith("pomodoro", expect.objectContaining({ name: "Pomodoro" }));
    const arg = api.scheduleNotificationAsync.mock.calls[0][0];
    expect(arg.trigger).toMatchObject({ type: "date", date: new Date(at), channelId: "pomodoro" });
    expect(arg.content.data).toEqual({ url: "/habitos/ht/pomodoro" });
    expect(arg.content.title).toBe("Terminó el foco");
    expect(arg.content.body).toBe("25 min de foco en Estudio.");
    expect(arg.content.sound).toBe(true);
  });
  it("a muted timer schedules a silent notification", async () => {
    const { api, scheduler } = make({ granted: true, canAskAgain: true });
    await scheduler.schedule({ at: 1, habitId: "h", title: "t", body: "b", silent: true });
    expect(api.scheduleNotificationAsync.mock.calls[0][0].content.sound).toBe(false);
    expect(api.setNotificationChannelAsync).toHaveBeenCalledWith("pomodoro-silent", expect.objectContaining({ sound: null }));
  });
  it("without permission nothing is scheduled and nobody is asked; the button asks", async () => {
    const { api, scheduler } = make({ granted: false, canAskAgain: true });
    await expect(scheduler.schedule({ at: 1, habitId: "h", title: "t", body: "b" })).resolves.toBeNull();
    expect(api.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await scheduler.canAsk()).toBe(true);
    await scheduler.ask();
    expect(api.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it("a scheduling failure is a null id, never a thrown error; cancel is safe", async () => {
    const { api, scheduler } = make({ granted: true, canAskAgain: true });
    api.scheduleNotificationAsync.mockRejectedValue(new Error("boom"));
    await expect(scheduler.schedule({ at: 1, habitId: "h", title: "t", body: "b" })).resolves.toBeNull();
    await scheduler.cancel("x");
    expect(api.cancelScheduledNotificationAsync).toHaveBeenCalledWith("x");
    api.cancelScheduledNotificationAsync.mockRejectedValue(new Error("gone"));
    await expect(scheduler.cancel("y")).resolves.toBeUndefined();
  });
});
