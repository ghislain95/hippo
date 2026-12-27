import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useBubble, WAKE, type Wake } from '@/ui/motion/useWake';

import { ON_DIVE } from './light';

/** By bubble, in the order they are left: how far beside the line, and how wide, in points. */
const BUBBLES = [
  { beside: -9, size: 6 },
  { beside: 7, size: 9 },
  { beside: -3, size: 5 },
  { beside: 11, size: 7 },
  { beside: -8, size: 10 },
  { beside: 4, size: 5 },
] as const;

/**
 * The bubbles that the mascot leaves where it has just passed (living-dive design D5): always there, and
 * unseen until `useWake` puts them somewhere, so that no scroll draws anything.
 */
export function WakeBubbles({ wake, bar }: { wake: Wake; bar: number }) {
  return (
    <View {...DECORATION} testID="dive-wake" style={[styles.page, { top: bar }]}>
      {BUBBLES.slice(0, WAKE.bubbles).map((bubble, rank) => (
        <Bubble key={rank} wake={wake} rank={rank} {...bubble} />
      ))}
    </View>
  );
}

type BubbleProps = { wake: Wake; rank: number; beside: number; size: number };

/** Its edge is on a view of its own: iOS draws a round edge again when its opacity changes. */
function Bubble({ wake, rank, beside, size }: BubbleProps) {
  return (
    <Animated.View testID="dive-bubble" style={[styles.bubble, useBubble(wake, rank)]}>
      <View
        style={[
          styles.edge,
          {
            left: beside - size / 2,
            top: -size / 2,
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    position: 'absolute',
    left: 0,
    width: 0,
    height: 0,
  },
  bubble: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  edge: {
    position: 'absolute',
    borderWidth: 1.4,
    borderColor: ON_DIVE,
  },
});
