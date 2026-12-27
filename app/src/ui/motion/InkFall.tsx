import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { useEntranceName, useEntranceWait } from './EntranceScope';
import { PALE } from './ink';
import { entrances, fallOf } from './movements';

/** How high the edge of the veil is, in points: a line takes its ink little by little. */
const EDGE = 48;

/**
 * A text that takes its ink from its first line to its last as it enters (living-fiche design D5), last in
 * the view that holds it: a veil in the colour of the page goes down off it, once, under an
 * `EntranceScope`. Beside the text and never around it: it is one text, selected and read as one, and
 * its handles go past its edges. The veil rests under its frame: if nothing plays, the text is seen.
 */
export function InkFall() {
  const name = useEntranceName();
  const wait = useEntranceWait();
  const reducedMotion = useReducedMotion();
  const { colors } = useTheme();
  // Decided once: another animation given later would play again.
  const [falling] = useState(() =>
    // The text is the second of what enters together: its veil goes with it.
    name === null || reducedMotion ? null : fallOf(wait + entrances[name].step),
  );
  return falling === null ? null : (
    <View {...DECORATION} testID="ink-fall" style={styles.frame}>
      <Animated.View
        testID="ink-veil"
        style={[
          styles.veil,
          {
            backgroundImage: `linear-gradient(to bottom, ${colors.background}00, ${colors.background} ${EDGE}px)`,
          },
          falling,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  veil: {
    position: 'absolute',
    top: -EDGE,
    bottom: 0,
    left: 0,
    right: 0,
    opacity: 1 - PALE,
    transform: [{ translateY: '100%' }],
  },
});
