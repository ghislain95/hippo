import Animated from 'react-native-reanimated';

import { Icon } from './Icon';
import { transitionOf } from './motion/movements';

type Props = {
  expanded: boolean;
  /** It then points down at once. */
  reducedMotion: boolean;
  /** The colour written on a filled surface that bears it; muted without it. */
  tintColor?: string;
};

/**
 * The arrow of a row that unfolds: to the right, then down, at the pace of what it unfolds (`Fold`).
 * Shared by the shelves, « Organiser » and the edition. Decorative: the state is told by the row.
 */
export function FoldArrow({ expanded, reducedMotion, tintColor }: Props) {
  return (
    <Animated.View
      testID="arrow"
      style={[
        { transform: [{ rotate: expanded ? '90deg' : '0deg' }] },
        reducedMotion ? null : transitionOf(expanded ? 'unfold' : 'fold', 'transform'),
      ]}
    >
      <Icon name="chevron.right" tintColor={tintColor} />
    </Animated.View>
  );
}
