import { useEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { STROKE_MS } from './movements';
import type { ScrollDistance } from './scroll';
import { AT_REST } from './sway';

const WAVE = 2 * Math.PI;

type Swim = {
  /** One stroke every so many points of its way. */
  beat: number;
  /** What `useAmbient` answers: it swims in its place too, at the pace of the other mascots. */
  moves: boolean;
};

/**
 * Where the wave of a body that swims is (living-dive design D5), on the UI thread: by the way it makes,
 * back the same on the way back, and by itself while it `moves`. The two add up: nothing is handed over
 * between them, and the body stops as it is, without a jump. For `SwimmingBody`.
 */
export function useSwim(way: ScrollDistance, { beat, moves }: Swim): ScrollDistance {
  const idle = useSharedValue(0);
  useEffect(() => {
    if (!moves) {
      return;
    }
    // A whole wave further is the same shape: from one stroke to the next, nothing is seen.
    const stroke = withTiming(idle.get() + WAVE, { duration: STROKE_MS, easing: Easing.linear });
    idle.set(withRepeat(stroke, -1));
    return () => cancelAnimation(idle);
  }, [idle, moves]);
  return useDerivedValue(() => AT_REST + (WAVE * way.get()) / beat + idle.get());
}
