import type { ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { AT_REST, leanOf, stripsOf, type Strip } from '@/ui/motion/sway';
import { swimAt, THREAD } from '@/ui/motion/thread';
import { useTurn } from '@/ui/motion/useTurn';
import { useTheme } from '@/ui/theme/useTheme';

import type { Thread } from './InkThread';
import { bodies, STRIPS } from './mascotCut';
import { mascotPieces } from './mascotPieces';

/**
 * `long`: in points. `reach`: how far its middle has to be over or under a room for nothing of it to be
 * in it (`app/art/thread.test.js`). `bend`: so small, it undulates more than the large one, or it would
 * not be seen; its tail goes some 4 points each way. `beat`: once every so many points of the page.
 */
export const SWIMMER = { long: 48, reach: 25, bend: 2.5, beat: 48 };

const { size, ...body } = bodies.diving;
const SCALE = SWIMMER.long / size.width;
const { head, strips } = stripsOf({ ...body, amplitude: SWIMMER.bend }, size, STRIPS / 2);
const pieces = stripsOf(body, size, STRIPS).strips;
/** Its five strips, half as many as its images: each holds two of them, at their place in it. */
const parts = strips.map((strip, index) => ({
  strip,
  held: [2 * index, 2 * index + 1].flatMap((piece) => {
    const box = pieces[piece]?.box;
    return box === undefined ? [] : [{ piece, box: { ...box, left: box.left - strip.box.left } }];
  }),
}));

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

  const images = mascotPieces.diving[scheme];
  return (
    <Animated.View testID="thread-mascot" style={[styles.swimmer, swimming, there]}>
      {/* At the size of its images, then brought to its own at once, as the large one (`Mascot`). */}
      <View style={[styles.pieces, size]}>
        <Image source={images.head} style={[styles.piece, head]} />
        {parts.map(({ strip, held }, index) => (
          <Bent key={index} strip={strip} down={down}>
            {held.map(({ piece, box }) => (
              <Image key={piece} source={images.strips[piece]} style={[styles.piece, box]} />
            ))}
          </Bent>
        ))}
      </View>
    </Animated.View>
  );
}

type BentProps = { strip: Strip; down: ScrollDistance; children: ReactNode };

/** A strip of its body, bent by the way it has made. */
function Bent({ strip, down, children }: BentProps) {
  const bent = useAnimatedStyle(() => ({
    transform: leanOf(strip, AT_REST + (2 * Math.PI * down.get()) / SWIMMER.beat),
  }));
  return (
    <Animated.View testID="thread-mascot-strip" style={[styles.strip, strip.box, bent]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Its middle is on the point that `swimAt` tells, from the corner of the room.
  swimmer: {
    position: 'absolute',
    left: -SWIMMER.long / 2,
    top: (-size.height * SCALE) / 2,
    width: SWIMMER.long,
    height: size.height * SCALE,
  },
  pieces: {
    position: 'absolute',
    left: 0,
    top: 0,
    transform: [{ scale: SCALE }],
    transformOrigin: 'top left',
  },
  strip: {
    position: 'absolute',
  },
  piece: {
    position: 'absolute',
    resizeMode: 'stretch',
  },
});
