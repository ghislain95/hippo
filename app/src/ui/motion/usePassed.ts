import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';

import type { ScrollDistance } from './scroll';

/** How far back up a threshold still holds, so that a finger that trembles there changes nothing. */
export const KEEPS = 8;

/** Whether a screen is scrolled past `threshold`, on the UI thread, for `useTurn` and `useTold`. */
export function usePassed(
  distance: ScrollDistance,
  threshold: number,
): Pick<SharedValue<boolean>, 'get'> {
  /** Its last answer, which it alone reads. */
  const before = useSharedValue(false);
  return useDerivedValue(() => {
    const now = distance.get() >= (before.get() ? threshold - KEEPS : threshold);
    before.set(now);
    return now;
  });
}
