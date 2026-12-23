import type { ViewProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

const transition = transitionOf('press', 'opacity');

type Props = ViewProps & { dimmed: boolean };

/** What fades back while something else is looked at, never what must be read: it loses its contrast. */
export function Dimmed({ dimmed, style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      {...props}
      style={[style, { opacity: dimmed ? 0.5 : 1 }, reducedMotion ? null : transition]}
    />
  );
}
