import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { transitionOf } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  /** The one chosen, or the field typed in. */
  chosen: boolean;
  /** How thick the edge of what it is in is: it goes over it. */
  edge?: number;
  style?: StyleProp<ViewStyle>;
};

const turning = transitionOf('turn', 'opacity');

/**
 * What tells the one chosen, an edge or a ground, in what is touched: it fades in and out in its place
 * (fluid-changes design D4). At once with reduced motion.
 */
export function ChosenLayer({ chosen, edge = 0, style }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      testID={chosen ? 'chosen' : undefined}
      pointerEvents="none"
      style={[
        styles.layer,
        { top: -edge, bottom: -edge, left: -edge, right: -edge },
        style,
        { opacity: chosen ? 1 : 0 },
        reducedMotion ? null : turning,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
  },
});
