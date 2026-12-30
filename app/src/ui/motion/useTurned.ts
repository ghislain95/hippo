import { useLayoutEffect, useState } from 'react';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf, type Movement } from './movements';

type Turning = {
  /** From 0, off, to 1, on. A change halfway takes it back from where it is. */
  part: SharedValue<number>;
  /** It is on its way: what is drawn of both states is there. */
  moves: boolean;
};

/**
 * How far something that is on or off is drawn so (fluid-changes design D4): what it is at the first drawing
 * does not play. At once with reduced motion.
 */
export function useTurned(on: boolean, name: Movement): Turning {
  const reducedMotion = useReducedMotion();
  const part = useSharedValue(on ? 1 : 0);
  // One state for both: React may drop what is set while it draws when another update waits.
  const [{ was, moves }, setTurning] = useState({ was: on, moves: false });
  if (on !== was) {
    setTurning({ was: on, moves: !reducedMotion });
  }
  useLayoutEffect(() => {
    const onEnd = () => setTurning((now) => (now.was === on ? { ...now, moves: false } : now));
    const goal = on ? 1 : 0;
    part.set(
      moves
        ? withTiming(goal, timingOf(name), (finished) => {
            if (finished) {
              scheduleOnRN(onEnd);
            }
          })
        : goal,
    );
  }, [moves, name, on, part]);
  return { part, moves };
}
