import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { shimmerOf } from '@/ui/motion/movements';

import { LIVELY } from './light';
import { ON_WATER } from './moments';

/** Out of step; the least of a star is still seen. Each star twinkles with one in three. */
const TWINKLES = [
  { duration: 1_900, phase: 0 },
  { duration: 2_300, phase: 0.4 },
  { duration: 2_700, phase: 0.8 },
];
const [BRIGHT, FAINT] = [{ opacity: 1 }, { opacity: 0.35 }];

type Props = {
  /** Parts of the frame they are in, from its left and its top. */
  places: readonly (readonly [across: number, down: number])[];
  /** What `useAmbient` answers for the whole scene. */
  moves: boolean;
};

/** The stars of a sky at night, in the frame they are given: three groups that twinkle, whatever their number. */
export function Stars({ places, moves }: Props) {
  return TWINKLES.map((twinkle, group) => (
    <Animated.View
      key={twinkle.duration}
      testID="scene-stars"
      style={[
        StyleSheet.absoluteFill,
        shimmerOf({
          from: BRIGHT,
          to: FAINT,
          ...twinkle,
          plays: moves && LIVELY.stars,
        }),
      ]}
    >
      {places
        .filter((_, star) => star % TWINKLES.length === group)
        .map(([across, down]) => (
          <View
            key={across}
            testID="scene-star"
            style={[styles.star, { left: `${across * 100}%`, top: `${down * 100}%` }]}
          />
        ))}
    </Animated.View>
  ));
}

const styles = StyleSheet.create({
  star: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: ON_WATER,
  },
});
