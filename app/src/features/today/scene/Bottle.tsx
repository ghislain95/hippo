import { Image, StyleSheet, type ImageRequireSource } from 'react-native';
import Animated from 'react-native-reanimated';

import { ambientOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useGivingWay } from '@/ui/motion/useGivingWay';

import { Layer } from './Layer';
import type { Look } from './moments';
import { BOTTLE, bottleSizes } from './sceneSizes';

const images: Record<Look['ground'], ImageRequireSource> = {
  light: require('../../../../assets/art/bottle.png'),
  dark: require('../../../../assets/art/bottle-night.png'),
};

/** How it leans at rest, halfway between the two ends of its swing. */
const LEANS = '14deg';

/** With the swell: it rises as it straightens up. Its foot never comes out of the front wave. */
const floats = ambientOf({
  from: [{ translateY: 3 }, { rotate: '17deg' }],
  to: [{ translateY: -3 }, { rotate: '11deg' }],
  duration: 3_200,
  rest: 0.5,
});

type Props = {
  /** The size of what is drawn in the air (`sceneSizes`). */
  unit: number;
  ground: Look['ground'];
  depth: ScrollDistance;
  /** What `useAmbient` answers for the whole scene. */
  moves: boolean;
  /** A finger is on its place (`BottlePress`). */
  held: boolean;
};

/**
 * The bottle of a Sunday (RG-167, sea-fantasies design D2), between the middle wave and the front one,
 * which hides its foot. A drawing: its place for a finger, and for VoiceOver, is `BottlePress`.
 */
export function Bottle({ unit, ground, depth, moves, held }: Props) {
  const { left, width, height, under } = bottleSizes(unit);
  const way = useGivingWay(held);
  return (
    <Layer
      of="middle"
      depth={depth}
      testID="scene-bottle"
      style={[styles.place, { left, bottom: -under, width, height }]}
    >
      <Animated.View testID="scene-bottle-float" style={[styles.floating, moves && floats]}>
        <Animated.View style={[styles.whole, way]}>
          <Image testID="scene-bottle-drawing" source={images[ground]} style={styles.whole} />
        </Animated.View>
      </Animated.View>
    </Layer>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
  },
  floating: {
    flex: 1,
    transform: [{ translateY: 0 }, { rotate: LEANS }],
    // About the point where it goes into the water.
    transformOrigin: `50% ${BOTTLE.over * 100}%`,
  },
  whole: {
    width: '100%',
    height: '100%',
  },
});
