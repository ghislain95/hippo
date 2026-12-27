import { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { seeThrough } from '@/ui/colour';
import { swingOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DUST, ON_DIVE } from './light';

/**
 * From the farthest to the nearest: how many grains, how wide in points, the share of the scroll that
 * carries them, and how they float by themselves: that many points up and down, each way in `floats` ms.
 */
const LAYERS = [
  { grains: 12, size: 2, share: 0.2, by: 4, floats: 5_300 },
  { grains: 9, size: 3.5, share: 0.42, by: 6, floats: 6_700 },
  { grains: 6, size: 5, share: 0.72, by: 9, floats: 4_600 },
] as const;

/** How much higher than the window a layer is before it comes back: a grain is never seen twice. */
const SPARE = 40;

/**
 * Two steps that never come back to the same place: each grain falls in the largest room left by the
 * ones before, the same at each start. Chance would make clumps.
 */
const STEPS = { across: 0.754_877_666_2, down: 0.569_840_290_998 };

type Props = {
  /** How far the water was carried (`useCarried`). */
  carried: ScrollDistance;
  /** What `useAmbient` answers for the whole water. */
  moves: boolean;
};

/**
 * The dust that floats in the water of « Plonger », at three depths (living-dive design D3): each layer
 * is moved whole, by one function. How strong a grain is stays in its colour, and never changes: the
 * darker the water behind it, the more it is seen. None with reduced motion. Its fifty grains are not
 * drawn again when the rays above it come to rest.
 */
export const Dust = memo(function Dust({ carried, moves }: Props) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) {
    return null;
  }
  return LAYERS.map((layer, depth) => (
    <Layer
      key={layer.share}
      {...layer}
      ink={seeThrough(ON_DIVE, DUST.strengths[depth]!)}
      // Not the same places as those of the layers before it.
      first={LAYERS.slice(0, depth).reduce((sum, { grains }) => sum + grains, 1)}
      carried={carried}
      moves={moves}
    />
  ));
});

type LayerProps = Props & (typeof LAYERS)[number] & { ink: string; first: number };

function Layer({ grains, size, share, by, floats, ink, first, carried, moves }: LayerProps) {
  const { width, height } = useWindowDimensions();
  const period = height + SPARE;
  const style = useAnimatedStyle(() => {
    const up = (carried.get() * share) % period;
    // Drawn twice, one period under the other: from there, and up by a period at most.
    return { transform: [{ translateY: up > 0 ? -up : -((up + period) % period) }] };
  });
  return (
    <Animated.View testID="dive-dust" style={[styles.layer, style]}>
      <Animated.View
        style={swingOf({
          from: { translateY: by },
          to: { translateY: -by },
          duration: floats,
          plays: moves,
        })}
      >
        {Array.from({ length: 2 * grains }, (_, index) => {
          const rank = first + (index % grains);
          const again = index < grains ? 0 : period;
          return (
            <View
              key={index}
              testID="dive-grain"
              style={[
                styles.grain,
                {
                  left: ((rank * STEPS.across) % 1) * width,
                  top: ((rank * STEPS.down) % 1) * period + again,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: ink,
                },
              ]}
            />
          );
        })}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  grain: {
    position: 'absolute',
  },
});
