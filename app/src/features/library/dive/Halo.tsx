import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { seeThrough } from '@/ui/colour';
import { swingOf } from '@/ui/motion/movements';

import { HALO } from './light';

/** From its middle to its edge, how much of it there is: soft, and nothing where it ends. */
const STOPS = [
  [1, 0],
  [0.31, 56],
  [0, 100],
] as const;

const INK = `radial-gradient(50% 50% at 50% 50%, ${STOPS.map(
  ([part, at]) => `${seeThrough(HALO.colour, HALO.strength * part)} ${at}%`,
).join(', ')})`;

/** It swells and goes back, by itself. */
const SWELLS = { from: { scale: 0.96 }, to: { scale: 1.04 }, duration: 2_900 };

type Props = {
  radius: number;
  /** What `useAmbient` answers; null, it never does: with reduced motion. */
  moves: boolean | null;
};

/**
 * The light around the mascot of « Plonger » (living-dive design D4), about the point that it is put at.
 * How strong it is belongs to a view around it: iOS draws a gradient again when its opacity changes.
 */
export function Halo({ radius, moves }: Props) {
  return (
    <View style={styles.middle}>
      <Animated.View
        testID="dive-halo-light"
        style={[
          styles.light,
          { left: -radius, top: -radius, width: 2 * radius, height: 2 * radius },
          moves === null ? null : swingOf({ ...SWELLS, plays: moves }),
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  middle: {
    width: 0,
    height: 0,
  },
  light: {
    position: 'absolute',
    backgroundImage: INK,
  },
});
