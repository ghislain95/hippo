import { useState } from 'react';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { ScrollDistance } from './scroll';

/** How far back it stays crossed, so that a finger that trembles there turns nothing. */
const KEEPS = 8;

/** Whether a scroll has gone past a point, on the UI thread (`useCrossed`). */
export type Crossed = Pick<SharedValue<boolean>, 'get'>;

/**
 * Whether a scroll has gone past a point, for `useTurn`. `beyond` says by how many points, less than 0
 * before it; not a number, as long as it is not known: not crossed.
 */
export function useCrossed(beyond: ScrollDistance): Crossed {
  /** Its last answer, which it alone reads: derived, so that what reads the answer comes after it. */
  const was = useSharedValue(false);
  const crossed = useDerivedValue(() => {
    const now = beyond.get() >= (was.get() ? -KEEPS : 0);
    was.set(now);
    return now;
  });
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [given] = useState<Crossed>(crossed);
  return given;
}

/**
 * The same for React, whose bars change their colours there: told once when it is crossed, once when
 * it no longer is, and of nothing else of the scroll.
 */
export function useToldCrossed(crossed: Crossed): boolean {
  const [told, setTold] = useState(false);
  useAnimatedReaction(
    () => crossed.get(),
    (now, before) => {
      if (now !== (before ?? false)) {
        scheduleOnRN(setTold, now);
      }
    },
  );
  return told;
}
