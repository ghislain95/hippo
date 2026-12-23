import type { ViewProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

const transition = transitionOf('leave', 'transform');

type Props = ViewProps & {
  /** How much lower than its place it is, in points. */
  down: number;
};

/**
 * What goes to another height on the screen: it slides there, at the pace of what a control sends
 * away (review-deck design D10). With reduced motion it is there at once.
 */
export function Slide({ down, style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      {...props}
      style={[style, { transform: [{ translateY: down }] }, reducedMotion ? null : transition]}
    />
  );
}
