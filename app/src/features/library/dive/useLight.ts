import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { timingOf } from '@/ui/motion/movements';
import { useParallax, type ScrollDistance } from '@/ui/motion/scroll';
import { useCrossed } from '@/ui/motion/useCrossed';

import { darknessAt, RAYS, raysAt, type Depth } from './light';

/** How much of the scroll the rays follow: they leave slower than the page. */
const FOLLOWS = -0.18;

export type Light = ReturnType<typeof useLight>;

/**
 * The light of « Plonger » (dive design D6, living-dive design D2): the night over its water, and the
 * rays of the first metres, by the scroll alone. The rays do not fade: a `veil` of the water covers them,
 * for iOS draws a gradient again at each change of its opacity. During a leap the way is not seen: `hold`
 * keeps both as they were, `release` takes them from there to those of the place reached, as a large
 * surface turns, or in the time of the climb.
 */
export function useLight(distance: ScrollDistance, depths: readonly Depth[]) {
  const heldNight = useSharedValue(0);
  const heldVeil = useSharedValue(0);
  /** From the light that is held, 0, to that of the scroll, 1. */
  const released = useSharedValue(1);
  const darkness = useDerivedValue(() => {
    const from = heldNight.get();
    return from + (darknessAt(depths, distance.get()) - from) * released.get();
  });
  const covered = useDerivedValue(() => {
    const from = heldVeil.get();
    return from + (1 - raysAt(distance.get()) - from) * released.get();
  });
  /** By their veil, and not by the scroll: a leap would take them away while they are seen. */
  const way = useDerivedValue(() => covered.get() * RAYS.reach);
  const drowned = useCrossed(useDerivedValue(() => way.get() - RAYS.reach));

  const night = useAnimatedStyle(() => ({ opacity: darkness.get() }));
  const veil = useAnimatedStyle(() => ({ opacity: covered.get() }));
  const raysUp = useParallax(way, FOLLOWS);

  const hold = useCallback(() => {
    heldNight.set(darkness.get());
    heldVeil.set(covered.get());
    released.set(0);
  }, [covered, darkness, heldNight, heldVeil, released]);
  const release = useCallback(
    (by: 'sheet' | 'climb') => {
      released.set(withTiming(1, timingOf(by)));
    },
    [released],
  );

  return { night, veil, raysUp, drowned, hold, release };
}
