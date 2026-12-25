import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { shimmerOf, type Light } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';

import { Layer } from './Layer';
import { glitterOf, LIVELY } from './light';
import type { Sun } from './moments';

/** The dashes, at the full size of the scene: the first under the horizon, then wider and wider. */
const DASHES = Array.from({ length: 7 }, (_, index) => ({
  top: 9 + 11 * index,
  width: 26 + 9 * index,
  opacity: 1 - 0.09 * index,
}));
const THICK = 2.5;

/** Out of step: each dash shimmers with one in three. */
const SHIMMERS = [
  { duration: 1_500, phase: 0 },
  { duration: 1_300, phase: 0.6 },
  { duration: 1_700, phase: 0.3 },
];
const WIDE: Light = { opacity: 1, transform: [{ scaleX: 1 }] };
const NARROW: Light = { opacity: 0.55, transform: [{ scaleX: 0.35 }] };

type Props = {
  sun: Sun;
  /** That of the sun, or of the moon. */
  colour: string;
  /** The size of what is drawn (`sceneSizes`). */
  unit: number;
  /** Where the far sea begins, from the bottom of the drawing. */
  horizon: number;
  depth: ScrollDistance;
  /** What `useAmbient` answers for the whole scene. */
  moves: boolean;
};

/**
 * What the sun or the moon leaves on the seas behind the front one (living-today design D3): right
 * under it, across the sea and down the scroll with it, and gone with it.
 */
export function Glitter({ sun, colour, unit, horizon, depth, moves }: Props) {
  const opacity = glitterOf(sun);
  if (opacity === 0) {
    return null;
  }
  return (
    <Layer
      of="sun"
      depth={depth}
      testID="scene-glitter-path"
      style={[styles.path, { height: horizon }]}
    >
      {SHIMMERS.map((shimmer, group) => (
        <Animated.View
          key={shimmer.duration}
          testID="scene-glitter"
          style={[
            styles.group,
            { left: `${sun.across * 100}%` },
            shimmerOf({ from: WIDE, to: NARROW, ...shimmer, plays: moves && LIVELY.glitter }),
          ]}
        >
          {DASHES.filter((_, dash) => dash % SHIMMERS.length === group).map((dash) => (
            <View
              key={dash.top}
              testID="scene-dash"
              style={[
                styles.dash,
                {
                  left: (-dash.width * unit) / 2,
                  top: dash.top * unit,
                  width: dash.width * unit,
                  backgroundColor: colour,
                  // None lies on another: dimmed one by one, they are as if dimmed together, and iOS
                  // does not draw them apart for it.
                  opacity: opacity * dash.opacity,
                },
              ]}
            />
          ))}
        </Animated.View>
      ))}
    </Layer>
  );
}

const styles = StyleSheet.create({
  path: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  // Of no width: it shrinks about the line under the sun.
  group: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
  },
  dash: {
    position: 'absolute',
    height: THICK,
    borderRadius: THICK / 2,
  },
});
