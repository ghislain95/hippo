import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageRequireSource,
} from 'react-native';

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
  /** The colour written on the surface that bears it. */
  on: string;
  /** 1 on a large surface; 0.5 on a small one, which shows more of the curves. */
  scale: number;
};

/**
 * The curves of an item that has no image (RG-147), over the whole of the frame it is in. The frames of
 * an item show the same drawing around the same point: it is only a window on it.
 */
export function InkPattern({ id, on, scale }: Props) {
  const { drawing, turn, centre } = patternOf(id);
  const { width: window } = useWindowDimensions();
  /** Points for a unit of the drawing: more on an iPhone that unfolds, where the frames are larger. */
  const unit = scale * Math.max(1, window / LARGEST.width);
  return (
    <View {...DECORATION} testID="ink-pattern" style={styles.frame}>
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
