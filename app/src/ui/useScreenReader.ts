import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { followSetting } from './followSetting';

const setting = followSetting('screenReaderChanged', () =>
  AccessibilityInfo.isScreenReaderEnabled(),
);
const read = () => setting.told() ?? false;

/**
 * Whether VoiceOver runs, followed while the app does, for what would keep a text out of the screen for
 * a while: iOS reads nothing there. False until iOS answers.
 */
export function useScreenReader(): boolean {
  return useSyncExternalStore(setting.subscribe, read);
}
