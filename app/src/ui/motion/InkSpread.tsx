import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { LANDS_MS, movements, spreadOf } from './movements';

type Props = {
  /** How much the tile received: its ink spreads when this grows. */
  count: number;
  /** Whether the tile comes because something flies to it: its ink spreads too. Asked once. */
  lands: () => boolean;
  colour: string;
  /** The side of the tile, and the radius of its corners, in points. */
  size: number;
  corner: number;
};

/**
 * The ink that spreads in a tile as what it receives lands in it (living-review design D6): behind its
 * icon and its number, the first in the tile. Two views, for the time it lasts; none with reduced motion.
 */
export function InkSpread({ count, lands, colour, size, corner }: Props) {
  const reducedMotion = useReducedMotion();
  const [{ before, turn, over }, setSpread] = useState(() => ({
    before: count,
    /** How many times it spread. */
    turn: lands() ? 1 : 0,
    /** The last one of which nothing is seen any more. */
    over: 0,
  }));
  if (count !== before) {
    // What it received was taken back: no ink for it.
    setSpread(
      count > before
        ? { before: count, turn: turn + 1, over }
        : { before: count, turn, over: turn },
    );
  }
  useEffect(() => {
    if (turn === over) {
      return;
    }
    const timer = setTimeout(
      () => setSpread((now) => ({ ...now, over: turn })),
      LANDS_MS + movements.ring.duration,
    );
    return () => clearTimeout(timer);
  }, [turn, over]);
  return reducedMotion || turn === over ? null : (
    <View {...DECORATION} testID="ink-spread" style={[styles.room, { borderRadius: corner }]}>
      <Animated.View
        key={turn}
        testID="ink-spread-circle"
        style={[
          styles.circle,
          // Around the icon, over the middle; to the corners, wherever they are.
          { left: -size / 2, top: -0.6 * size, width: 2 * size, height: 2 * size },
          { borderRadius: size, backgroundColor: colour },
          SPREADS,
        ]}
      />
    </View>
  );
}

/** The very same at each drawing: Reanimated plays another one from its start. */
const SPREADS = spreadOf();

const styles = StyleSheet.create({
  room: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  circle: {
    // Unseen until the engine plays its animation, and once it is over.
    opacity: 0,
    position: 'absolute',
  },
});
