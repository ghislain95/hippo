import { useEffect } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { movements, timingOf } from '@/ui/motion/movements';
import { MARGIN_STROKE } from '@/ui/motion/stroke';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';

const image: ImageRequireSource = require('../../../assets/art/margin-stroke.png');

type Props = {
  /** A pen draws it when it is first shown, once what brings the text has landed; else it is there. */
  draws: boolean;
  /** How much further to the left the margin is: past a box or a number the text is in, in points. */
  aside?: number;
};

/**
 * The stroke of ink in the margin of what the user wrote (item-title design D7), as high as what it is in:
 * from its top, as a hand marks a text. A frame that comes from above cuts it, and it goes as much down in
 * the frame. Simply there with reduced motion. Another drawing of it is another one: give it a key.
 */
export function MarginStroke({ draws, aside = 0 }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const drawn = useSharedValue(draws && !reducedMotion ? 0 : 1);
  useEffect(() => {
    if (reducedMotion) {
      drawn.set(1);
    } else if (drawn.get() === 0) {
      drawn.set(withDelay(movements.enter.duration, withTiming(1, timingOf('inked'))));
    }
  }, [drawn, reducedMotion]);
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateY: `${((drawn.get() - 1) * 100).toFixed(2)}%` }],
  }));
  const content = useAnimatedStyle(() => ({
    transform: [{ translateY: `${((1 - drawn.get()) * 100).toFixed(2)}%` }],
  }));
  return (
    <View
      {...DECORATION}
      testID="margin-stroke"
      style={[styles.stroke, { left: -MARGIN_STROKE.aside - aside }]}
    >
      <Animated.View testID="margin-stroke-frame" style={[styles.whole, styles.cut, frame]}>
        <Animated.View testID="margin-stroke-content" style={[styles.whole, content]}>
          <Image
            source={image}
            resizeMode="stretch"
            style={[styles.image, { tintColor: colors.accent }]}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stroke: {
    bottom: MARGIN_STROKE.inset,
    position: 'absolute',
    top: MARGIN_STROKE.inset,
    width: MARGIN_STROKE.width,
  },
  whole: {
    ...StyleSheet.absoluteFill,
  },
  cut: {
    overflow: 'hidden',
  },
  image: {
    height: '100%',
    width: '100%',
  },
});
