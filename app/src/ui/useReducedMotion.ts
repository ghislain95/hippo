import { useCallback, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion as useReducedMotionAtLaunch } from 'react-native-reanimated';

import { followSetting } from './followSetting';

const setting = followSetting('reduceMotionChanged', () =>
  AccessibilityInfo.isReduceMotionEnabled(),
);

/**
 * Whether iOS is set to reduce motion, followed while the app runs: the only source of the app
 * (motion-foundation design D6). Every control that can be pressed reads it, so iOS is asked once
 * for all of them. Until it answers, what Reanimated read at launch: that one never changes after.
 */
export function useReducedMotion(): boolean {
  const atLaunch = useReducedMotionAtLaunch();
  const read = useCallback(() => setting.told() ?? atLaunch, [atLaunch]);
  return useSyncExternalStore(setting.subscribe, read);
}
