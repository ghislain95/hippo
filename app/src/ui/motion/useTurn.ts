import { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';

/**
 * The style of what is laid over something to give it another colour: it comes whole once `there` is
 * true, and goes once it is false, by its opacity and by itself, whatever the finger does meanwhile. A
 * scroll that says `there` can stop anywhere: nothing stays halfway. At once with reduced motion.
 */
export function useTurn(there: Pick<SharedValue<boolean>, 'get'>) {
  const reducedMotion = useReducedMotion();
  const turn = timingOf('turn');
  return useAnimatedStyle(() => {
    const opacity = there.get() ? 1 : 0;
    return { opacity: reducedMotion ? opacity : withTiming(opacity, turn) };
  });
}
