import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { KEEPS } from '@/ui/motion/useCrossed';
import { useTold } from '@/ui/motion/useTold';

/** No stop yet: the title of the first one is still on the page. */
const SURFACE = -1;

/**
 * The stop being crossed, the last one reached, -1 before the first one. `reached` are the distances
 * from which each one is (`reachedAt`). React is told once by stop.
 */
export function useCrossedStop(distance: ScrollDistance, reached: readonly number[]): number {
  /** Its last answer, which it alone reads. */
  const before = useSharedValue(SURFACE);
  const crossed = useDerivedValue(() => {
    const y = distance.get();
    const last = reached.findLastIndex((from) => from <= y);
    const kept = before.get();
    const keeps = last < kept && y >= (reached[kept] ?? Number.POSITIVE_INFINITY) - KEEPS;
    const answer = keeps ? kept : last;
    before.set(answer);
    return answer;
  });
  return useTold(crossed, SURFACE);
}
