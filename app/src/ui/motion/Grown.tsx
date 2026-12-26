import type { ViewProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

/** How large it is then: less than what is between two tiles of the review. */
const GROWN = 1.08;

const transition = transitionOf('press', 'transform');

type Props = ViewProps & { grown: boolean };

/**
 * What stands out from the others while a finger is about to send it something (living-review design D6):
 * a little larger. Never the only sign of it: with reduced motion it keeps its size.
 */
export function Grown({ grown, style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      {...props}
      style={[
        style,
        reducedMotion ? null : [{ transform: [{ scale: grown ? GROWN : 1 }] }, transition],
      ]}
    />
  );
}
