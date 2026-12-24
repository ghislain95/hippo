import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { entrances, timingOf } from './movements';

/** From how far what is reached comes, in points: a hint of the way that was taken. */
const RISE = 3 * entrances.content.rise;

/** Which way a leap goes; null when nobody knows, and what is reached comes in at its place. */
export type Way = 'down' | 'up' | null;

/**
 * One short movement to a far place of a page (dive design D5), whatever the distance: what is shown
 * goes, `land` puts the page there, out of sight, then what is there comes in by the side it was on.
 * `style` is for a view around all that is scrolled. Not with reduced motion, nor for a place already
 * in sight: the caller goes there itself, but on the way of another leap (`leaping`), which would land
 * after it.
 */
export function useLeap() {
  const there = useSharedValue(1);
  const from = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    opacity: there.get(),
    transform: [{ translateY: from.get() }],
  }));

  const leap = useCallback(
    (way: Way, land: () => void) => {
      const comeIn = () => {
        const side = way === null ? 0 : way === 'down' ? RISE : -RISE;
        from.set(withSequence(withTiming(side, { duration: 0 }), withTiming(0, timingOf('enter'))));
        there.set(withTiming(1, timingOf('enter')));
      };
      const arrive = () => {
        try {
          land();
        } finally {
          // Whatever happened there: a page left out of sight is a page lost.
          comeIn();
        }
      };
      there.set(
        withTiming(0, timingOf('fade'), (finished) => {
          // Not when another one took its place: that one lands.
          if (finished) {
            scheduleOnRN(arrive);
          }
        }),
      );
    },
    [from, there],
  );

  const leaping = useCallback(() => there.get() < 1, [there]);

  return { style, leap, leaping };
}
