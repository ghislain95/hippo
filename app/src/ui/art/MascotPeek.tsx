import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import {
  ambientOf,
  bubblesOf,
  PEEK,
  peekOf,
  timingOf,
  type PeekPlace,
} from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';

import { BubbleGroup } from './BubbleGroup';
import { DECORATION } from './decoration';
import { Mascot } from './Mascot';

/** How high the mascot is, of which the head alone is seen, in points. */
const HEIGHT = 150;

/** Wider than the mascot by what it leans. */
const WIDTH = 120;

/** Between two blinks (ms). */
const BLINKS = 4_600;

/** By a few points, up and down, in 4.2 s: it breathes there. */
const bob = ambientOf({
  from: [{ translateY: 0 }, { rotate: '0deg' }],
  to: [{ translateY: 4 }, { rotate: '-2deg' }],
  duration: 2_100,
  rest: 0,
});

/** Where the bubbles of a jump start, how far aside they go, and when (ms). */
const BUBBLES = [
  { left: 34, top: 56, aside: -16, wait: 0 },
  { left: 62, top: 44, aside: 4, wait: 90 },
  { left: 92, top: 52, aside: 18, wait: 180 },
];

type Props = {
  /** How far the edge it looks over is from the lower one of what it is in, in points. */
  bottom: number;
  /** The middle of what it comes from behind, from the left of what it is in. */
  middle: number;
  /** How far under the edge it is cut: where what is over it hides the cut. */
  sunk: number;
  /** What it does there. It goes to each place from where it is, on its way too. */
  place: PeekPlace;
  /** What `useAmbient` answers: it bobs and blinks. */
  moves: boolean;
};

/**
 * The mascot that looks over an edge and stays there (living-fiche design D8, fiche-end design D5), where
 * its `place` says (`peekOf`). First drawn, it is under the edge: if nothing plays, nothing is seen. Its
 * head alone shows, so its body is still. What it comes from behind is opaque, wider than it, and drawn
 * after it: its cut is seen neither in a round corner nor under a glass. The caller leaves it out with
 * reduced motion.
 */
export function MascotPeek({ bottom, middle, sunk, place, moves }: Props) {
  const [start] = useState(() => peekOf('under', sunk)[0]!);
  const down = useSharedValue(PEEK.frame - start.above);
  const lean = useSharedValue(start.lean);
  // Only what is under depends on it: elsewhere, its steps would play again.
  const depth = place === 'under' ? sunk : 0;
  useEffect(() => {
    const steps = peekOf(place, depth);
    const along = (to: (step: (typeof steps)[number]) => number) =>
      withSequence(
        ...steps.map((step) =>
          withDelay(
            step.wait,
            withTiming(to(step), { ...timingOf(step.pace), duration: step.takes }),
          ),
        ),
      );
    down.set(along(({ above }) => PEEK.frame - above));
    lean.set(along((step) => step.lean));
  }, [place, depth, down, lean]);
  const there = useAnimatedStyle(() => ({
    transform: [{ translateY: down.get() }, { rotate: `${lean.get()}deg` }],
  }));
  const height = PEEK.frame + sunk;
  return (
    <View
      {...DECORATION}
      testID="mascot-peek"
      style={[styles.place, { height, bottom: bottom - sunk, left: middle - WIDTH / 2 }]}
    >
      <View testID="mascot-peek-frame" style={[styles.frame, { height }]}>
        <Animated.View testID="mascot-peeking" style={[styles.mascot, there]}>
          <Animated.View testID="mascot-bobbing" style={moves ? bob : null}>
            <Mascot pose="awake" height={HEIGHT} moves={false} blinks={moves ? BLINKS : null} />
          </Animated.View>
        </Animated.View>
      </View>
      {place === 'jumps' ? <Splash /> : null}
    </View>
  );
}

/** The bubbles of its jump, in the ink of the page: over the edge too, which cuts the mascot alone. */
function Splash() {
  const { colors } = useTheme();
  // Made once: given again, they would play again.
  const [groups] = useState(() =>
    BUBBLES.map(({ wait, aside, ...at }) => ({ ...at, rising: bubblesOf(wait, aside) })),
  );
  return groups.map((group, order) => (
    <BubbleGroup
      key={group.left}
      testID="peek-bubbles"
      order={order}
      colour={colors.accent}
      {...group}
    />
  ));
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    width: WIDTH,
  },
  frame: {
    alignItems: 'center',
    overflow: 'hidden',
  },
  mascot: {
    transformOrigin: '50% 60%',
  },
});
