import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { PEEK, peekOf } from '@/ui/motion/movements';

import { DECORATION } from './decoration';
import { Mascot } from './Mascot';

/** How high the mascot is, of which the head alone is seen, in points. */
const HEIGHT = 150;

/** Wider than the mascot by what it leans. */
const WIDTH = 104;

/**
 * The mascot looks over an edge, `bottom` points above the lower one of what it is in, sways and goes, once,
 * when it is first drawn (living-fiche design D8): the caller takes it away `PEEK_MS` later, and leaves
 * it out with reduced motion. Its place is under the edge: if nothing plays, nothing is seen. Its body
 * is still: its head alone shows, for two seconds.
 */
export function MascotPeek({ bottom }: { bottom: number }) {
  // Decided once: another animation given later would play again.
  const [peeking] = useState(peekOf);
  return (
    <View {...DECORATION} testID="mascot-peek" style={[styles.frame, { bottom }]}>
      <Animated.View testID="mascot-peeking" style={[styles.under, peeking]}>
        <Mascot pose="awake" height={HEIGHT} moves={false} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    right: 32,
    width: WIDTH,
    height: PEEK.height,
    overflow: 'hidden',
    alignItems: 'center',
  },
  under: {
    transform: [{ translateY: PEEK.under }],
  },
});
