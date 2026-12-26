import type { ComponentProps } from 'react';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf, type Movement } from './movements';

/** How far from its place it is, in points: lower, or to the right. One way or the other, for good. */
type Way = { down: number; across?: never } | { across: number; down?: never };

type Props = ComponentProps<typeof Animated.View> &
  Way & {
    /** The movement it goes with; that of what a control sends away by default. */
    pace?: Movement;
  };

/**
 * What goes to another place on the screen: it slides there, at the pace of what a control sends away
 * (review-deck design D10), up and down or `across` (filing-sheet design D8). With reduced motion it is
 * there at once.
 */
export function Slide({ down, across, pace = 'leave', style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  const place = across === undefined ? { translateY: down } : { translateX: across };
  return (
    <Animated.View
      {...props}
      style={[
        style,
        { transform: [place] },
        reducedMotion ? null : transitionOf(pace, 'transform'),
      ]}
    />
  );
}
