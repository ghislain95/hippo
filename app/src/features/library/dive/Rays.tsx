import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';

import { seeThrough } from '@/ui/colour';
import { useAmbient } from '@/ui/art/useAmbient';
import { swingOf } from '@/ui/motion/movements';
import { useTold } from '@/ui/motion/useTold';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ON_DIVE, RAYS } from './light';
import type { Light } from './useLight';

/** In points: they start above the screen, where nothing shows how they do. */
const RAY = { width: 100, height: 760, top: -80 };

/** Where the middle of each is, as a share of the width, and how long it takes to go across (ms). */
const PLACES = [
  { at: 0.04, sways: 8_600 },
  { at: 0.27, sways: 10_100 },
  { at: 0.57, sways: 9_300 },
  { at: 0.83, sways: 7_900 },
  { at: 1.01, sways: 9_700 },
] as const;

/** They open like a fan: how much more each turns than the one before, and how far it sways (degrees). */
const OPENS = 7;
const SWAY = 3.5;

const INK = `radial-gradient(50% 100% at 50% 0%, ${seeThrough(ON_DIVE, RAYS.strength)}, ${seeThrough(ON_DIVE, 0)})`;

/**
 * Whether the rays sway: while the screen is seen, a minute at most, and not once their veil is whole.
 * For both drawings of them, which keep in step.
 */
export function useRaysMove({ drowned }: Pick<Light, 'drowned'>): boolean {
  return useAmbient({ covered: useTold(drowned, false) }).moves;
}

type Props = {
  up: Light['raysUp'];
  /** `useRaysMove`. */
  moves: boolean;
};

/**
 * The rays of light of the first metres (living-dive design D2). Each fades on its sides and at its foot
 * by its own ink. They are only ever moved: what makes them paler on the way down is over them.
 */
export function Rays({ up, moves }: Props) {
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View testID="dive-rays" style={[StyleSheet.absoluteFill, up]}>
      {PLACES.map(({ at, sways }, index) => {
        const turn = (2 - index) * OPENS;
        // One goes to the left while the next one goes to the right.
        const side = index % 2 === 0 ? SWAY : -SWAY;
        return (
          <Animated.View
            key={at}
            testID="dive-ray"
            style={[
              styles.ray,
              { left: at * width - RAY.width / 2, transform: [{ rotate: `${turn}deg` }] },
              reducedMotion
                ? null
                : swingOf({
                    from: { rotate: `${turn - side}deg` },
                    to: { rotate: `${turn + side}deg` },
                    duration: sways,
                    plays: moves,
                  }),
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ray: {
    position: 'absolute',
    top: RAY.top,
    width: RAY.width,
    height: RAY.height,
    transformOrigin: 'top',
    backgroundImage: INK,
  },
});
