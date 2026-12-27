import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { leanOf, stripsOf, type Strip } from '@/ui/motion/sway';

import { bodies, STRIPS } from './mascotCut';
import { mascotPieces } from './mascotPieces';

const { size, ...body } = bodies.diving;
const pieces = stripsOf(body, size, STRIPS).strips;

/** The mascot that dives, cut to undulate at one size: `swimmerOf`. */
export type Swimmer = ReturnType<typeof swimmerOf>;

/**
 * The mascot that dives, `long` points from its head to its tail, cut in five strips, half as many as its
 * images: each holds two of them, at their place in it. `bend`: how much more than the large one it
 * undulates; the smaller it is, the more it has to for it to be seen. Once, outside of what is drawn.
 */
export function swimmerOf({ long, bend }: { long: number; bend: number }) {
  const { head, strips } = stripsOf({ ...body, amplitude: bend }, size, STRIPS / 2);
  const scale = long / size.width;
  return {
    size: { width: long, height: size.height * scale },
    scale,
    head,
    parts: strips.map((strip, index) => ({
      strip,
      held: [2 * index, 2 * index + 1].flatMap((piece) => {
        const box = pieces[piece]?.box;
        return box === undefined
          ? []
          : [{ piece, box: { ...box, left: box.left - strip.box.left } }];
      }),
    })),
  };
}

type Props = {
  swimmer: Swimmer;
  /** Where its wave is, on the UI thread: `AT_REST`, it is the straightest. */
  phase: ScrollDistance;
  /** What is behind it (`Mascot`). */
  ground: 'light' | 'dark';
  /** Those of its drawing and of its strips are made from it. */
  testID: string;
};

/**
 * The body of the mascot that swims, bent by what makes it advance: the thread of Aujourd'hui, the line of
 * « Plonger ». Its head keeps its shape.
 */
export function SwimmingBody({ swimmer: { scale, head, parts }, phase, ground, testID }: Props) {
  const images = mascotPieces.diving[ground];
  return (
    // At the size of its images, then brought to its own at once, as the large one (`Mascot`).
    <View style={[styles.pieces, size, { transform: [{ scale }] }]}>
      <Image testID={`${testID}-drawing`} source={images.head} style={[styles.piece, head]} />
      {parts.map(({ strip, held }, index) => (
        <Bent key={index} strip={strip} phase={phase} testID={`${testID}-strip`}>
          {held.map(({ piece, box }) => (
            <Image key={piece} source={images.strips[piece]} style={[styles.piece, box]} />
          ))}
        </Bent>
      ))}
    </View>
  );
}

type BentProps = { strip: Strip; phase: ScrollDistance; testID: string; children: ReactNode };

function Bent({ strip, phase, testID, children }: BentProps) {
  const bent = useAnimatedStyle(() => ({ transform: leanOf(strip, phase.get()) }));
  return (
    <Animated.View testID={testID} style={[styles.strip, strip.box, bent]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pieces: {
    position: 'absolute',
    left: 0,
    top: 0,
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
