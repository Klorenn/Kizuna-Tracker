import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { runBackgroundSync } from "./run";

export const SYNC_TASK = "kizuna-sync";
/** Android's own floor. The system picks the moment; it can be much later. */
export const SYNC_EVERY_MIN = 15;

// At import time (index.ts loads this first): Android starts the app without any screen to run it.
TaskManager.defineTask(SYNC_TASK, async () =>
  (await runBackgroundSync()) ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed,
);

/** Called with a session. Registering again is harmless; a phone that forbids it still syncs with the app open. */
export async function registerBackgroundSync(): Promise<void> {
  try {
    await BackgroundTask.registerTaskAsync(SYNC_TASK, { minimumInterval: SYNC_EVERY_MIN });
  } catch {
    // restricted by the system
  }
}

export async function unregisterBackgroundSync(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(SYNC_TASK)) await BackgroundTask.unregisterTaskAsync(SYNC_TASK);
}
