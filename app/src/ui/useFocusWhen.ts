import { useEffect, useRef, type RefObject } from 'react';
import { AccessibilityInfo, type TextInstance, type ViewInstance } from 'react-native';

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
    return focusLater(() => view.current);
  }, [when]);
  return view;
}

/**
 * Gives VoiceOver's focus to a view in a later task: React Native (0.88) sends the event before it
 * mounts what was just drawn. Returns what gives it up.
 */
export function focusLater(view: () => ViewInstance | TextInstance | null): () => void {
  const sending = setTimeout(() => {
    const target = view();
    if (target !== null) {
      AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    }
  }, 0);
  return () => clearTimeout(sending);
}
