import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, type KeyboardMetrics } from 'react-native';

/**
 * The height of what the keyboard covers at the bottom of the screen, 0 when it is hidden: told by
 * iOS as it starts to move, its changes of height included (suggestions, emojis, dictation).
 */
export function useKeyboardHeight(): number {
  // Already shown when the sheet opens over a search, it may not move again.
  const [height, setHeight] = useState(() => covered(Keyboard.metrics()));

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardWillChangeFrame', ({ endCoordinates }) =>
      setHeight(covered(endCoordinates)),
    );
    return () => subscription.remove();
  }, []);

  return height;
}

/** What a keyboard covers at the bottom of the screen, a floating or leaving part not counted. */
export function covered(keyboard: KeyboardMetrics | null | undefined): number {
  // With « Prefer Cross-Fade Transitions », iOS tells a hidden keyboard by an empty frame at the top.
  if (!keyboard || keyboard.height === 0) {
    return 0;
  }
  return Math.max(Dimensions.get('window').height - keyboard.screenY, 0);
}
