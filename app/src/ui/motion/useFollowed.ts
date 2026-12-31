import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { ScrollDistance } from './scroll';

/**
 * Points a millisecond: beyond, the eye no longer follows what a scroll carries. A finger that scrolls stays
 * under it (740 to 1 300 points a second): only a page that is thrown goes faster.
 */
const FASTEST = 1.5;

/** Over how long the speed is measured (ms): iOS may tell two places of the scroll at almost the same time. */
const MEASURED_MS = 48;

/** How long the screen has to be slower before what it lost is there again (ms). */
const BACK_MS = 120;

const at = { duration: 0 };

/**
 * Whether the eye follows what a scroll carries, on the UI thread: false while the screen is thrown
 * faster than `FASTEST`, and until it has been slower for a moment. For `useTurn`.
 */
export function useFollowed(distance: ScrollDistance) {
  const lost = useSharedValue(0);
  const measured = useSharedValue({ y: 0, time: 0 });
  useAnimatedReaction(
    () => distance.get(),
    (now) => {
      const from = measured.get();
      const time = Date.now();
      const ms = time - from.time;
      if (ms < MEASURED_MS) {
        return;
      }
      measured.set({ y: now, time });
      if (Math.abs(now - from.y) / ms > FASTEST) {
        // Told again as long as it is too fast: it comes back by itself after the last time.
        lost.set(withSequence(withTiming(1, at), withDelay(BACK_MS, withTiming(0, at))));
      }
    },
  );
  return useDerivedValue(() => lost.get() === 0);
}
