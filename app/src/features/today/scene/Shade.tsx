import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { driftOf } from '@/ui/motion/movements';

import { LIVELY, SHADE, shadeOf } from './light';
import type { Sun } from './moments';

/** A band comes back every `period` points, `reach` on each side of its middle; as slow as the waves. */
const BANDS = { period: 240, reach: 96, duration: 29_000 };

/** The ink of a band, `opacity` of 1, as `#RRGGBBAA`. */
const inkOf = (opacity: number) =>
  `${SHADE.colour}${Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0')}`;

type Props = {
  sun: Sun;
  /** What `useAmbient` answers for the whole scene. */
  moves: boolean;
};

/**
 * The bands of shade that pass in the water by day, over the front sea and under what is written
 * (living-today design D3): one view, wider than the scene by a band. Each fades on all its sides: the
 * wave above would otherwise show where it is cut.
 */
export function Shade({ sun, moves }: Props) {
  const { width } = useWindowDimensions();
  const strength = shadeOf(sun);
  if (strength === 0) {
    return null;
  }
  const { period, reach, duration } = BANDS;
  // In the ink itself: iOS would draw a view that is not opaque apart.
  const [dark, clear] = [inkOf(SHADE.opacity * strength), inkOf(0)];
  const bands = Array.from(
    { length: Math.ceil((width + period) / period) },
    (_, band) =>
      `radial-gradient(${reach}px 50% at ${(band + 0.5) * period}px 50%, ${dark}, ${clear})`,
  );
  return (
    <Animated.View
      {...DECORATION}
      testID="scene-shade"
      style={[
        styles.shade,
        { width: width + period, backgroundImage: bands.join(', ') },
        driftOf({ period, duration, phase: 0, plays: moves && LIVELY.shade, backwards: true }),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  shade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
});
