import type { ComponentProps } from 'react';
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageRequireSource,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from './decoration';
import { LARGEST, PATTERN, patternOf } from './patternOf';

const drawings: ImageRequireSource[] = [
  require('../../../assets/art/pattern-1.png'),
  require('../../../assets/art/pattern-2.png'),
  require('../../../assets/art/pattern-3.png'),
  require('../../../assets/art/pattern-4.png'),
];

/** Light enough for an icon to be read over the curves. */
const OPACITY = 0.34;

type Props = {
  /** The identifier of what it is drawn for: its curves depend on it alone. */
  id: string;
  /** The largest frame it fills, that of an item when absent (`categoryPattern`). */
  frame?: typeof LARGEST;
  /**
   * The colour of the curves: the one written on the surface that bears them or, where texts lie over
   * them, its opposite (`categoryFill`, `curves`).
   */
  on: string;
  /** 1 on a large surface; 0.5 on a small one, which shows more of the curves. */
  scale: number;
  /** Moves the curves inside their frame, which stays: a style of `ui/motion/`. */
  glide?: ComponentProps<typeof Animated.View>['style'];
};

/**
 * The curves of an item that has no image (RG-147), or of a category, over the whole of the frame they
 * are in. The frames of one show the same drawing around the same point: it is only a window on it.
 */
export function InkPattern({ id, frame, on, scale, glide }: Props) {
  const { drawing, turn, centre } = patternOf(id, frame);
  const { width: window } = useWindowDimensions();
  /** Points for a unit of the drawing: more on an iPhone that unfolds, where the frames are larger. */
  const unit = scale * Math.max(1, window / LARGEST.width);
  const curves = (
    <Image
      testID="ink-pattern-image"
      source={drawings[drawing]}
      style={[
        styles.drawing,
        {
          width: PATTERN.width * unit,
          height: PATTERN.height * unit,
          marginLeft: -centre.x * unit,
          marginTop: -centre.y * unit,
          transform: [{ scaleX: turn % 2 === 0 ? 1 : -1 }, { scaleY: turn < 2 ? 1 : -1 }],
          tintColor: on,
        },
      ]}
    />
  );
  return (
    <View {...DECORATION} testID="ink-pattern" style={styles.frame}>
      {/* On a sheet of its own: the transform of the curves turns them. */}
      {glide === undefined ? (
        curves
      ) : (
        <Animated.View testID="ink-pattern-glide" style={[StyleSheet.absoluteFill, glide]}>
          {curves}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  drawing: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    opacity: OPACITY,
  },
});
