import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { timingOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';

import { darknessAt, type Depth } from './light';

/**
 * The night over the water of « Plonger » (dive design D6): only its opacity follows the scroll. During
 * a leap the way is not seen: `hold` keeps the night as it was, `release` takes it from there to the
 * one of the place reached, as a large surface turns.
 */
export function useNight(distance: ScrollDistance, light: readonly Depth[]) {
  const held = useSharedValue(0);
  /** From the night that is held, 0, to that of the scroll, 1. */
  const released = useSharedValue(1);
  const darkness = useDerivedValue(() => {
    const from = held.get();
    return from + (darknessAt(light, distance.get()) - from) * released.get();
  });
  const style = useAnimatedStyle(() => ({ opacity: darkness.get() }));

  const hold = useCallback(() => {
    held.set(darkness.get());
    released.set(0);
  }, [darkness, held, released]);
  const release = useCallback(() => {
    released.set(withTiming(1, timingOf('sheet')));
  }, [released]);

  return { style, hold, release };
}
