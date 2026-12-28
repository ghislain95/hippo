import { StyleSheet, View } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { ON_PICTURE } from '@/ui/onPicture';

/** The bubbles of a group, which comes back every third one: their place around its middle, their size. */
const GROUPS = [
  [
    [-13, 6, 8],
    [3, -7, 5],
    [12, 9, 11],
  ],
  [
    [-9, -8, 4],
    [5, 3, 12],
    [16, -10, 6],
  ],
  [
    [-15, -2, 10],
    [0, 10, 5],
    [10, -6, 7],
  ],
] as const;

type Props = {
  testID: string;
  /** Which group it is on the way of what leaves them, from 0. */
  order: number;
  /** Where its middle is in the view it is in, in points. */
  left: number;
  top: number;
  /** `bubblesOf`, made once by the caller: given again, it would play again. */
  rising: CSSAnimationProperties;
  /** Of its edge: ivory, for a dark ground. */
  colour?: string;
};

/**
 * Three bubbles that the mascot leaves behind (`Crossing`, `RisingSea`, `MascotPeek`):
 * unseen until the engine plays their movement, and after it. That one is on the view around them, which
 * has no edge of its own: iOS would make it again at each change of its opacity.
 */
export function BubbleGroup({ testID, order, left, top, rising, colour = ON_PICTURE }: Props) {
  return (
    <Animated.View testID={testID} style={[styles.group, { left, top }, rising]}>
      {GROUPS[order % GROUPS.length]?.map(([x, y, size]) => (
        <View
          key={x}
          style={[
            styles.bubble,
            {
              left: x - size / 2,
              top: y - size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: colour,
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  group: {
    position: 'absolute',
    width: 0,
    height: 0,
    opacity: 0,
  },
  bubble: {
    position: 'absolute',
    borderWidth: 1.4,
  },
});
