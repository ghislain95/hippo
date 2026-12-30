import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Moon } from '@/ui/art/Moon';
import { moonAt } from '@/ui/art/moonPhase';
import { mix } from '@/ui/colour';
import type { ScrollDistance } from '@/ui/motion/scroll';

import { Layer } from './Layer';
import type { Look, Sun } from './moments';
import { useSceneNow } from './SceneClock';
import { UNDER } from './sceneSizes';
import { Stars } from './Stars';

/** Radii at the full size of the scene; the moon is smaller. */
const SUN = { disc: 34, halo: 59 };
const RINGS = [
  { radius: 46, opacity: 0.5 },
  { radius: SUN.halo, opacity: 0.26 },
];
const MOON = 0.72;

/** Parts of the sky, from its left and its top. */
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
  /** Where the far sea begins, from the end of the frame. */
  const end = horizon + UNDER;
  return (
    <View testID="scene-sky-frame" style={styles.frame}>
      <View
        testID="scene-gradient"
        style={[
          styles.sky,
          {
            bottom: horizon,
            backgroundImage: `linear-gradient(to bottom, ${look.sky.top}, ${look.sky.horizon})`,
          },
        ]}
      />
      {stars > 0 ? (
        <View style={[styles.sky, { bottom: end, opacity: stars }]}>
          <Stars places={STARS} moves={moves} />
        </View>
      ) : null}
      <Layer
        of="sun"
        depth={depth}
        testID="scene-sun-path"
        style={[styles.sky, { top: SUN.halo * size, bottom: end }]}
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
          {body === 'moon' ? (
            <MoonNow look={look} up={up} radius={Math.round(SUN.disc * size)} />
          ) : (
            <View
              testID="scene-sun-disc"
              style={[circle(SUN.disc * size), { backgroundColor: look.sun }]}
            />
          )}
          {RINGS.map(({ radius, opacity }) => (
            <View
              key={radius}
              testID="scene-sun-ring"
              style={[circle(radius * size), styles.ring, { borderColor: look.sun, opacity }]}
            />
          ))}
        </View>
      </Layer>
    </View>
  );
}

/** The moon in the phase it has at the minute of the scene (sea-fantasies design D5), around the point it is in. */
function MoonNow({ look, up, radius }: { look: Look; up: number; radius: number }) {
  const now = useSceneNow();
  const phase = useMemo(() => moonAt(now), [now]);
  /** The sky at its height: at dusk its two colours are far apart. */
  const sky = mix(look.sky.horizon, look.sky.top, Math.min(Math.max(up, 0), 1));
  return (
    <View style={circle(radius)}>
      <Moon phase={phase} size={2 * radius} colour={look.sun} sky={sky} testID="scene-sun-disc" />
    </View>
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
  // It ends where the seas behind do: a sun that has set would be seen through the front one, which is not
  // quite opaque.
  frame: {
    ...StyleSheet.absoluteFill,
    bottom: -UNDER,
    overflow: 'hidden',
  },
  sky: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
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
