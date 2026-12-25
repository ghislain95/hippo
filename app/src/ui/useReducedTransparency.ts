import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { followSetting } from './followSetting';

const setting = followSetting('reduceTransparencyChanged', () =>
  AccessibilityInfo.isReduceTransparencyEnabled(),
);
const read = () => setting.told() ?? false;

/**
 * Whether iOS is set to reduce transparency, followed while the app runs: the only source of the app,
 * for its glass (glass-bars design D2). Until iOS answers it is not: its own glass is readable then too.
 */
export function useReducedTransparency(): boolean {
  return useSyncExternalStore(setting.subscribe, read);
}
