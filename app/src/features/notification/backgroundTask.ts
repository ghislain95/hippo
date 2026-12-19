// The only importer of expo-background-task and expo-task-manager (morning-notification design D4):
// a task iOS runs when it decides, never on schedule. No log in this module (ADR-0027).
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

const TASK = 'hippo-morning-edition';

/** Inexact, in minutes: iOS often ignores it (Expo SDK 58 docs, expo-background-task). */
const MINIMUM_INTERVAL = 30;

/**
 * Defines what the task does: called at module load (the task-manager docs: a task launched in the
 * background finds no component mounted). A failure is answered as such, never thrown.
 */
export function defineMorningTask(run: () => Promise<void>): void {
  TaskManager.defineTask(TASK, async () => {
    try {
      await run();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/**
 * Asks iOS for the task while `on`, withdraws it otherwise. A task already asked is not asked
 * again: each request would push its earliest start further.
 */
export async function keepMorningTask(on: boolean): Promise<void> {
  const registered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (on && !registered) {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: MINIMUM_INTERVAL });
  } else if (!on && registered) {
    await BackgroundTask.unregisterTaskAsync(TASK);
  }
}

/** Calls `listener` when iOS ends the task before it finished; answers how to stop. */
export function onMorningTaskExpired(listener: () => void): () => void {
  const subscription = BackgroundTask.addExpirationListener(listener);
  return () => subscription.remove();
}
