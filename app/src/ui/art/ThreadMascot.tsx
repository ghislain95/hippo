import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { AT_REST } from '@/ui/motion/sway';
import { swimAt, THREAD } from '@/ui/motion/thread';
import { useTurn } from '@/ui/motion/useTurn';
import { useTheme } from '@/ui/theme/useTheme';

import type { Thread } from './InkThread';
import { SwimmingBody, swimmerOf } from './SwimmingBody';

/**
 * `long`: in points. `reach`: how far its middle has to be over or under a room for nothing of it to be
 * in it (`app/art/thread.test.js`). `bend`: so small, it undulates more than the large one, or it would
 * not be seen; its tail goes some 4 points each way. `beat`: once every so many points of the page.
 */
export const SWIMMER = { long: 48, reach: 25, bend: 2.5, beat: 48 };

const swimmer = swimmerOf(SWIMMER);

type Props = {
  thread: Thread;
  /** Where the room starts, down the page. */
  top: ScrollDistance;
};

/**
 * The mascot, small, that dives at the tip of the ink thread in a room (living-today design D8), led by
 * the tip alone: it stops when the page does. A room that the tip was in while the large mascot was
 * still seen has none, nor has any while the page is thrown. Its room cuts it, and turns it to the side
 * the thread goes to.
 */
export function ThreadMascot({ thread: { tip, mascotFrom, followed }, top }: Props) {
  const { scheme } = useTheme();
  const { width } = useWindowDimensions();
  /** How far under the top of the room it is, held where it is not seen: nothing is written there. */
  const down = useDerivedValue(() => {
    const { reach } = SWIMMER;
    const under = tip.get() - top.get();
    return under > -reach && top.get() - reach >= mascotFrom.get()
      ? Math.min(under, THREAD.height + reach)
      : -reach;
  });
  const swimming = useAnimatedStyle(() => ({ transform: swimAt(down.get(), width) }));
  const there = useTurn(followed);

  /** By the way it has made. */
  const phase = useDerivedValue(() => AT_REST + (2 * Math.PI * down.get()) / SWIMMER.beat);

  return (
    <Animated.View testID="thread-mascot" style={[styles.swimmer, swimming, there]}>
      <SwimmingBody swimmer={swimmer} phase={phase} ground={scheme} testID="thread-mascot" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Its middle is on the point that `swimAt` tells, from the corner of the room.
  swimmer: {
    position: 'absolute',
    left: -swimmer.size.width / 2,
    top: -swimmer.size.height / 2,
    ...swimmer.size,
  },
});
