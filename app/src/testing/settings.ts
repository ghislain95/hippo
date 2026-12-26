// The accessibility settings of iOS as they change while the app runs. Imported by tests only.
import { AccessibilityInfo } from 'react-native';

/**
 * iOS tells that a setting changed. What follows it (`ui/followSetting`) keeps what it was last told
 * once all is unmounted: a file with a test that turns one on tells it off before the next.
 */
export function tellSetting(
  event: 'reduceMotionChanged' | 'screenReaderChanged',
  on: boolean,
): void {
  jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
    if (type === event) {
      (listener as (enabled: boolean) => void)(on);
    }
  });
}

/** Neither reduced motion nor VoiceOver, whatever the test before said: in a `beforeEach`. */
export function resetSettings(): void {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  tellSetting('reduceMotionChanged', false);
  tellSetting('screenReaderChanged', false);
}
