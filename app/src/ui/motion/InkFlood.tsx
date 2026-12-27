import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { INK_GROUND, ON_PICTURE } from '@/ui/onPicture';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { floodOf } from './movements';

/** How wide its front is once it has spread, in points: it grows with the disc, and is seen from halfway on. */
const EDGE = 4;

/**
 * Ivory at 60 %: iOS lays it on the ink of the disc itself, not on what is around. It is then 3.6:1 at
 * least on every colour of the night; at 50 %, 2.8:1 on its furthest sea.
 */
const FRONT = `${ON_PICTURE}99`;

type Props = {
  /** It has had the time to spread, by the clock of its screen: it is there, whatever was played. */
  there: boolean;
};

/**
 * The ink that floods the whole window from its middle, over what is shown, the same in both themes
 * (hundredth-item design D8): in a view that fills the window, under what is written on it. Its front is
 * edged in ivory: ink on the night of the review, nobody would see it come. With reduced motion it is
 * there at once.
 */
export function InkFlood({ there }: Props) {
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  if (there || reducedMotion) {
    return <View {...DECORATION} testID="ink-ground" style={styles.ground} />;
  }
  // To the corners of the window, and its edge just beyond them.
  const radius = Math.ceil(Math.hypot(width, height) / 2) + EDGE;
  return (
    <Animated.View
      {...DECORATION}
      testID="ink-flood"
      style={[
        styles.disc,
        {
          left: width / 2 - radius,
          top: height / 2 - radius,
          width: 2 * radius,
          height: 2 * radius,
          borderRadius: radius,
        },
        FLOODS,
      ]}
    />
  );
}

/** The very same at each drawing: Reanimated plays another one from its start. */
const FLOODS = floodOf();

const styles = StyleSheet.create({
  ground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: INK_GROUND,
  },
  disc: {
    position: 'absolute',
    backgroundColor: INK_GROUND,
    borderColor: FRONT,
    borderWidth: EDGE,
    // It holds nothing to cut: so iOS draws the edge itself, where React Native would paint it in a
    // picture as large as the disc.
    overflow: 'hidden',
    // Unseen until the engine plays its movement, whose first image comes with the next drawing.
    transform: [{ scale: 0 }],
  },
});
