import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const isAppActive = () => AppState.currentState === 'active';

function followApp(tell: () => void) {
  const subscription = AppState.addEventListener('change', tell);
  return () => subscription.remove();
}

/**
 * Whether the app is in front, followed while it runs: for what moves, or waits, only while it is seen.
 * False as soon as iOS covers it, before it suspends the app, whose timers then all fire as it wakes.
 */
export function useAppActive(): boolean {
  return useSyncExternalStore(followApp, isAppActive);
}
