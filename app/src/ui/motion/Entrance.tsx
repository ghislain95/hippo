import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { usePlaysEntrance } from './EntranceScope';
import { stagger, timingOf } from './movements';

/** How far below its place an element starts, in points. */
const RISE = 8;

type Props = {
  children: ReactNode;
  /** Its place among what enters together, from 0: each waits a little longer, up to a limit. */
  order?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * An element that rises into place and fades in, once, when its `EntranceScope` is first drawn
 * (motion-foundation design D4); anywhere else, and any other time, it is simply there. With reduced
 * motion it only fades in, without waiting for its turn.
 */
export function Entrance({ children, ...props }: Props) {
  const plays = usePlaysEntrance();
  return plays ? (
    <Entering {...props}>{children}</Entering>
  ) : (
    <View testID={props.testID} style={props.style}>
      {children}
    </View>
  );
}

function Entering({ children, order = 0, style, testID }: Props) {
  const reducedMotion = useReducedMotion();
  const entered = useSharedValue(0);

  useEffect(() => {
    entered.set(
      reducedMotion
        ? withTiming(1, timingOf('fade'))
        : withDelay(Math.min(order, stagger.most) * stagger.step, withTiming(1, timingOf('enter'))),
    );
  }, [entered, order, reducedMotion]);

  const entering = useAnimatedStyle(() => ({
    opacity: entered.get(),
    transform: [{ translateY: reducedMotion ? 0 : (1 - entered.get()) * RISE }],
  }));

  return (
    <Animated.View testID={testID} style={[style, entering]}>
      {children}
    </Animated.View>
  );
}
