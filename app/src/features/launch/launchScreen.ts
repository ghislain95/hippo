import { hide, preventAutoHideAsync, setOptions } from 'expo-splash-screen';

// What iOS shows until the first screen can be read (capture-and-states design D1). A native build
// made before this module has none of it: `expo-splash-screen` then does nothing, and iOS shows the
// app at its first drawing, as before.

/**
 * A safety, never waited for when the copy answers: the app is shown as it is. Long enough for a slow
 * start: before React has drawn anything, what is behind is an empty window.
 */
export const LAUNCH_LIMIT_MS = 4_000;

/** How it leaves (ms), the same with reduced motion: nothing moves. */
export const EXIT = { fade: true, duration: 200 };

/** What shows the app whatever happens; null unless the launch screen is held. */
let limit: ReturnType<typeof setTimeout> | null = null;

/** Who is told that the app is shown. */
const listeners = new Set<() => void>();

/** Keeps the launch screen until `showApp`, `LAUNCH_LIMIT_MS` at most. */
export function holdLaunchScreen(): void {
  // Before anything else, and outside React: whatever fails from here on, the launch screen leaves.
  limit = setTimeout(showApp, LAUNCH_LIMIT_MS);
  try {
    setOptions(EXIT);
    // Not kept, it leaves at the first drawing: the app is only seen a little early.
    preventAutoHideAsync().catch(() => undefined);
  } catch {
    // The same: never a reason not to start.
  }
}

/** Shows the app, once: later calls do nothing. */
export function showApp(): void {
  if (limit !== null) {
    clearTimeout(limit);
    limit = null;
    hide();
    listeners.forEach((tell) => tell());
  }
}

/** Whether the launch screen is over the app, for `useSyncExternalStore`. */
export function isLaunchScreenHeld(): boolean {
  return limit !== null;
}

/** Calls `listener` once the app is shown; returns how to stop. */
export function onAppShown(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
