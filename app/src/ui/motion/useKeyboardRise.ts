import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { covered } from '@/ui/useKeyboardHeight';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { keyboardTimingOf } from './movements';

export type KeyboardRise = {
  /** What it covers at the bottom of the screen once it is where it goes, in points. */
  height: number;
  /** What it covers now, on the UI thread: it goes with it, all the way. */
  risen: SharedValue<number>;
};

/**
 * The keyboard, for what is moved with it by its place alone (item-title design D6): in the duration and with
 * the curve of iOS, its changes of height included. At once with reduced motion, and when iOS gives no
 * duration.
 */
export function useKeyboardRise(): KeyboardRise {
  const reducedMotion = useReducedMotion();
  const [height, setHeight] = useState(() => covered(Keyboard.metrics()));
  const risen = useSharedValue(height);
  useEffect(() => {
    const listening = Keyboard.addListener(
      'keyboardWillChangeFrame',
      ({ duration, endCoordinates }) => {
        const next = covered(endCoordinates);
        setHeight(next);
        risen.set(reducedMotion || !duration ? next : withTiming(next, keyboardTimingOf(duration)));
      },
    );
    return () => listening.remove();
  }, [reducedMotion, risen]);
  return { height, risen };
}
