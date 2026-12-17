import { useEffect, useRef, type RefObject } from 'react';
import { AccessibilityInfo, type ViewInstance } from 'react-native';

/**
 * Gives VoiceOver's focus to a view when `when` becomes true: for what takes the place of the
 * control just pressed, which would leave it nowhere.
 */
export function useFocusWhen(when: boolean): RefObject<ViewInstance | null> {
  const view = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!when) {
      return;
    }
    // In a later task: React Native (0.88) sends this event before it mounts what was just drawn.
    const sending = setTimeout(() => {
      if (view.current !== null) {
        AccessibilityInfo.sendAccessibilityEvent(view.current, 'focus');
      }
    }, 0);
    return () => clearTimeout(sending);
  }, [when]);
  return view;
}
