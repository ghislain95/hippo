import { useEffect, useRef, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { movements, timingOf } from './movements';

/**
 * How much it grows, and when: it is at its largest as what it receives, which goes with `leave`,
 * lands in it.
 */
const [GROWTH, WAIT] = [0.12, movements.leave.duration - movements.press.duration];

type Props = {
  /** How much it received: it grows when this does. */
  count: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** What receives something: it grows a little and goes back to its size, once (review-deck design D10). */
export function Swell({ count, children, style, testID }: Props) {
  const reducedMotion = useReducedMotion();
  const swell = useSharedValue(0);
  const before = useRef(count);

  useEffect(() => {
    const grew = count > before.current;
    before.current = count;
    if (grew && !reducedMotion) {
      swell.set(
        withDelay(
          WAIT,
          withSequence(withTiming(1, timingOf('press')), withTiming(0, timingOf('enter'))),
        ),
      );
    }
  }, [count, reducedMotion, swell]);

  const swelling = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + swell.get() * GROWTH }],
  }));
  return (
    <Animated.View testID={testID} style={[style, swelling]}>
      {children}
    </Animated.View>
  );
}
