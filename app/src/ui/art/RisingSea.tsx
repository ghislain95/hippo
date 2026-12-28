import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { archOf, bubblesOf, ebbOf, sailAt, sailOf, tideOf, whenOf } from '@/ui/motion/movements';

import { BubbleGroup } from './BubbleGroup';
import { DECORATION } from './decoration';
import { Mascot } from './Mascot';
import { SEA_TOPS, seaWayOf } from './seaWay';
import type { SeaLook } from './water';
import { Wave, waveUnit } from './Wave';

/** Where the sea is: it `rises`, `covers` the window, then `falls`. */
export type SeaPhase = 'rises' | 'covers' | 'falls';

/** The furthest first: each is drawn over the one behind it. */
const SEAS = ['far', 'middle', 'near'] as const;

/** How high the mascot is, in points, and how far down the window, as a part of its height. */
const HEIGHT = 120;
const DOWN = 0.38;

/** Where it leaves bubbles, as parts of its way, and how far aside each group drifts, in points. */
const WAKE = [
  [0.26, -8],
  [0.36, 10],
  [0.46, -5],
  [0.56, 12],
  [0.66, -10],
  [0.76, 6],
] as const;

/** They come out from under its tail: once its middle is that much further on its way. */
const TAIL = 0.12;

type Size = { width: number; height: number };

type Props = {
  /** The colours it keeps to its end. */
  look: SeaLook;
  phase: SeaPhase;
  /** The window as it was when the sea started: its ways are made once. */
  window: Size;
};

/**
 * The sea that rises from under the screen until it covers all of it, then goes down again, with the
 * mascot that dives across it, once (rising-sea design D8, D9): in a view that fills the window, over
 * everything, as long as its owner says. It takes no touch itself. Never with reduced motion: the owner
 * draws none.
 *
 * What must not stop on its way has a view to itself, since Reanimated plays a curve at each step: the
 * fall is around the rise, whose last points still go on when it covers.
 */
export function RisingSea({ look, phase, window }: Props) {
  const { over, way } = seaWayOf(window);
  // Decided once: another animation given later would play again.
  const [{ tide, ebb }] = useState(() => ({ tide: tideOf(way), ebb: ebbOf(way) }));
  const unit = waveUnit(window);
  return (
    <Animated.View
      {...DECORATION}
      testID="rising-sea"
      style={[styles.fill, phase === 'falls' && ebb]}
    >
      <Animated.View
        testID="rising-sea-tide"
        style={[
          styles.waves,
          {
            top: -over,
            height: window.height + over,
            // Under the screen until the engine plays: nothing flashes. Then at its place, whatever was
            // played.
            transform: [{ translateY: phase === 'rises' ? way : 0 }],
          },
          tide,
        ]}
      >
        {SEAS.map((sea) => (
          <View key={sea} style={[styles.wave, { top: SEA_TOPS[sea] * unit }]}>
            <Wave sea={sea} look={look} moves testID={`rising-${sea}`} />
          </View>
        ))}
        <Dive top={over + DOWN * window.height} width={window.width} />
      </Animated.View>
    </Animated.View>
  );
}

/** The mascot and its bubbles, on the water: they rise and fall with it. */
function Dive({ top, width }: { top: number; width: number }) {
  const [{ start, sail, arch, wake }] = useState(() => ({
    start: sailAt(width, 0).translateX,
    sail: sailOf(width),
    arch: archOf(),
    wake: WAKE.map(([part, aside]) => ({
      place: sailAt(width, part),
      rising: bubblesOf(whenOf('sail', part + TAIL), aside),
    })),
  }));
  return (
    <View testID="rising-sea-dive" style={[styles.dive, { top }]}>
      {wake.map(({ place, rising }, index) => (
        <BubbleGroup
          key={index}
          testID="rising-sea-bubbles"
          order={index}
          left={width / 2 + place.translateX}
          top={HEIGHT / 2 + place.translateY}
          rising={rising}
        />
      ))}
      <Animated.View
        testID="rising-sea-sail"
        // Beyond the edge until the engine plays.
        style={[{ transform: [{ translateX: start }] }, sail]}
      >
        <Animated.View testID="rising-sea-arch" style={arch}>
          <Mascot pose="diving" height={HEIGHT} ground="dark" moves />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  waves: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  wave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  dive: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEIGHT,
    alignItems: 'center',
  },
});
