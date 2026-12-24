import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { transitionOf } from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  percent: number;
  colour: string;
  height: 'bar' | 'thinBar';
  /** Its end moves to each new place, for what is done in a few steps; else it is simply there. */
  moves?: boolean;
};

/** A reading progress, decorative: the percentage is written beside it. Its track is visible. */
export function ProgressBar({ percent, colour, height, moves = false }: Props) {
  const theme = useTheme();
  return (
    <View
      testID="progress-bar"
      style={[
        styles.track,
        {
          height: theme.sizes[height],
          borderRadius: height === 'bar' ? theme.radius.pill : 0,
          backgroundColor: theme.colors.border,
        },
      ]}
    >
      {moves ? (
        <MovingFill percent={percent} colour={colour} />
      ) : (
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colour }]} />
      )}
    </View>
  );
}

const transition = transitionOf('move', 'transform');

/** The fill at its full width, scaled from its left: only `transform` is ever animated. */
function MovingFill({ percent, colour }: Pick<Props, 'percent' | 'colour'>) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      testID="progress-fill"
      style={[
        styles.fill,
        styles.fromLeft,
        { backgroundColor: colour, transform: [{ scaleX: percent / 100 }] },
        reducedMotion ? null : transition,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  track: {
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  fromLeft: {
    transformOrigin: 'left',
  },
});
