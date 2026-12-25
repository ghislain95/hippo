import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { shimmerOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';

import { Layer } from './Layer';
import { LIVELY } from './light';
import { ON_WATER, type Look, type Sun } from './moments';
import { UNDER } from './sceneSizes';

/** Radii at the full size of the scene; the moon is smaller. */
const SUN = { disc: 34, halo: 59 };
const RINGS = [
  { radius: 46, opacity: 0.5 },
  { radius: SUN.halo, opacity: 0.26 },
];
const MOON = 0.72;

/** Parts of the sky, from its left and its top; each star twinkles with one in three. */
const STARS = [
  [0.05, 0.62],
  [0.13, 0.2],
  [0.24, 0.48],
  [0.38, 0.86],
  [0.47, 0.3],
  [0.53, 0.06],
  [0.69, 0.4],
  [0.84, 0.74],
  [0.95, 0.12],
] as const;
/** Out of step; the least of a star is still seen. */
const TWINKLES = [
  { duration: 1_900, phase: 0 },
  { duration: 2_300, phase: 0.4 },
  { duration: 2_700, phase: 0.8 },
];
const [BRIGHT, FAINT] = [{ opacity: 1 }, { opacity: 0.35 }];

type Props = {
  look: Look;
  sun: Sun;
  /** How bright the stars are, from 0 to 1 (`starsAt`). */
  stars: number;
  /** The size of what is drawn (`sceneSizes`). */
  unit: number;
  /** Where the far sea begins, from the bottom of the drawing. */
  horizon: number;
  depth: ScrollDistance;
  /** What `useAmbient` answers for the whole scene. */
  moves: boolean;
};

/**
 * The sky under the date (today-scene design D1): its colours, a few stars, and the sun or the moon,
 * at its place of the minute. Nothing of it goes above its frame, which begins under the date: at its
 * highest, the outer ring of the sun touches the top.
 */
export function Sky({ look, sun, stars, unit, horizon, depth, moves }: Props) {
  const { body, across, up } = sun;
  const size = body === 'moon' ? MOON * unit : unit;
  return (
    <>
      <View
        testID="scene-gradient"
        style={[
          styles.sky,
          {
            bottom: horizon - UNDER,
            backgroundImage: `linear-gradient(to bottom, ${look.sky.top}, ${look.sky.horizon})`,
          },
        ]}
      />
      {stars > 0 ? (
        <View style={[styles.sky, { bottom: horizon, opacity: stars }]}>
          {TWINKLES.map((twinkle, group) => (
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
              {STARS.filter((_, star) => star % TWINKLES.length === group).map(([x, y]) => (
                <View
                  key={x}
                  testID="scene-star"
                  style={[styles.star, { left: `${x * 100}%`, top: `${y * 100}%` }]}
                />
              ))}
            </Animated.View>
          ))}
        </View>
      ) : null}
      <Layer
        of="sun"
        depth={depth}
        testID="scene-sun-path"
        style={[styles.sky, { top: SUN.halo * size, bottom: horizon }]}
      >
        <View
          testID="scene-sun"
          style={[
            styles.middle,
            {
              left: `${across * 100}%`,
              // Under the horizon, down to where its outer ring is under the hollows of the far sea.
              bottom: up < 0 ? up * (SUN.halo * size + UNDER) : `${up * 100}%`,
            },
          ]}
        >
          <View
            testID="scene-sun-disc"
            style={[circle(SUN.disc * size), { backgroundColor: look.sun }]}
          />
          {RINGS.map(({ radius, opacity }) => (
            <View
              key={radius}
              testID="scene-sun-ring"
              style={[circle(radius * size), styles.ring, { borderColor: look.sun, opacity }]}
            />
          ))}
        </View>
      </Layer>
    </>
  );
}

/** A circle around the point it is in. */
const circle = (radius: number) =>
  ({
    position: 'absolute',
    left: -radius,
    top: -radius,
    width: 2 * radius,
    height: 2 * radius,
    borderRadius: radius,
  }) as const;

const styles = StyleSheet.create({
  sky: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  star: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: ON_WATER,
  },
  middle: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  ring: {
    borderWidth: 1,
  },
});
