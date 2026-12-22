import { useCallback, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion as useReducedMotionAtLaunch } from 'react-native-reanimated';

/** What iOS last told; null until it does. Kept for the next control that asks. */
let told: boolean | null = null;
const listeners = new Set<() => void>();
let stop: () => void = () => undefined;

function start(): () => void {
  let awaited = true;
  const tell = (reduced: boolean) => {
    // What iOS tells now wins over the answer still awaited.
    awaited = false;
    told = reduced;
    listeners.forEach((listener) => listener());
  };
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', tell);
  AccessibilityInfo.isReduceMotionEnabled().then(
    (enabled) => {
      if (awaited) {
        tell(enabled);
      }
    },
    () => undefined,
  );
  return () => {
    awaited = false;
    subscription.remove();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    stop = start();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop();
    }
  };
}

/**
 * Whether iOS is set to reduce motion, followed while the app runs: the only source of the app
 * (motion-foundation design D6). Every control that can be pressed reads it, so iOS is asked once
 * for all of them. Until it answers, what Reanimated read at launch: that one never changes after.
 */
export function useReducedMotion(): boolean {
  const atLaunch = useReducedMotionAtLaunch();
  const read = useCallback(() => told ?? atLaunch, [atLaunch]);
  return useSyncExternalStore(subscribe, read);
}
