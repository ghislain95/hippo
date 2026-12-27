import { useCallback, useState } from 'react';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { timingOf } from './movements';
import type { ScrollDistance } from './scroll';

/** About what a screen thrown by a finger makes between two images, in points. */
const STEP = 60;

/**
 * How far a scroll has carried what floats behind it, on the UI thread (living-dive design D3): the way
 * it made, each step of `STEP` points at most, so that a list sent elsewhere never shakes it. `stream`
 * carries it by itself, `by` that many points, over the time of the `climb`; the scroll adds up with it.
 */
export function useCarried(distance: ScrollDistance) {
  const scrolled = useSharedValue(0);
  const streamed = useSharedValue(0);
  useAnimatedReaction(
    () => distance.get(),
    (now, before) => {
      if (before !== null) {
        scrolled.set(scrolled.get() + Math.min(Math.max(now - before, -STEP), STEP));
      }
    },
  );
  const sum = useDerivedValue(() => scrolled.get() + streamed.get());
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [way] = useState<ScrollDistance>(sum);
  const stream = useCallback(
    (by: number) => streamed.set(withTiming(streamed.get() + by, timingOf('climb'))),
    [streamed],
  );
  return { way, stream };
}
