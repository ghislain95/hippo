import { memo } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import type { Knot } from '@/ui/motion/line';
import type { ScrollDistance } from '@/ui/motion/scroll';

import { ON_DIVE } from './light';
import type { Places } from './places';

const crossingImage: ImageRequireSource = require('../../../../assets/art/dive-line-crossing.png');
const endImage: ImageRequireSource = require('../../../../assets/art/dive-line-end.png');

/**
 * The two drawings of the line, in points (`app/art/dive-line.svg` and `dive-line-end.svg`): from side
 * to side, going to the right; and from the right to the middle of the bottom, behind the mascot, then
 * round and under it, where it ends: the mascot sleeps on it, `asleep` points high. `down` is the height
 * of the curve, `across` its width, `margin` what is on its left.
 */
export const DIVE_LINE = {
  stroke: 2.5,
  crossing: { width: 262, height: 208, margin: 4, across: 254, down: 208 },
  end: { width: 214, height: 280, margin: 83, across: 127, down: 186, asleep: 140 },
};

/** A stroke of ink, seen without being looked at. */
const QUIET = 0.35;

/** How far above the first stop the line starts: what is seen of it when the screen is pulled. */
const ABOVE = 600;

/** How many stops are drawn after the one being crossed: more than the tallest screen holds. */
const AHEAD = 4;

type Props = {
  places: Places;
  /** The height of the native bar, under which the line starts. */
  bar: number;
  /** How far the list is scrolled, negative when it is pulled. */
  pulled: ScrollDistance;
  /** The stop being crossed, -1 at the surface: only the line around it is drawn. */
  crossed: number;
};

/**
 * The ink line of « Plonger » (dive design D7), under the list and scrolled with it: the mascot is
 * between the two, over the line and behind the cards.
 */
export const DiveLine = memo(function DiveLine({ places, bar, pulled, crossed }: Props) {
  const { stops, line } = places;
  const scrolled = useAnimatedStyle(() => ({ transform: [{ translateY: -pulled.get() }] }));

  const [first] = line;
  if (first === undefined) {
    return null;
  }
  const from = stops[crossed - 1]?.y ?? -ABOVE;
  const to = stops[crossed + 1 + AHEAD]?.y ?? Number.POSITIVE_INFINITY;
  const knots = [{ y: -ABOVE, x: first.x }, ...line];
  return (
    <Animated.View {...DECORATION} testID="dive-line" style={[styles.page, { top: bar }, scrolled]}>
      {knots.slice(1).flatMap((knot, index) => {
        const above = knots[index]!;
        return above.y < to && knot.y > from ? (
          <Piece key={above.y} from={above} to={knot} last={index === line.length - 1} />
        ) : (
          []
        );
      })}
    </Animated.View>
  );
});

/** From a knot to the next one: a straight stroke, or a drawing stretched between the two. */
function Piece({ from, to, last }: { from: Knot; to: Knot; last: boolean }) {
  const down = to.y - from.y;
  const across = Math.abs(to.x - from.x);
  if (across === 0) {
    return (
      <View
        testID="dive-line-straight"
        style={[
          styles.piece,
          {
            left: from.x - DIVE_LINE.stroke / 2,
            top: from.y,
            width: DIVE_LINE.stroke,
            height: down,
            backgroundColor: ON_DIVE,
          },
        ]}
      />
    );
  }
  const drawing = last ? DIVE_LINE.end : DIVE_LINE.crossing;
  const [wider, taller] = [across / drawing.across, down / drawing.down];
  // The crossing is drawn to the right: to the left, it is the same one in a mirror.
  const mirrored = !last && to.x < from.x;
  return (
    <Image
      testID={last ? 'dive-line-end' : 'dive-line-crossing'}
      source={last ? endImage : crossingImage}
      resizeMode="stretch"
      style={[
        styles.piece,
        {
          left: Math.min(from.x, to.x) - drawing.margin * wider,
          top: from.y,
          width: drawing.width * wider,
          height: drawing.height * taller,
          tintColor: ON_DIVE,
          transform: mirrored ? [{ scaleX: -1 }] : undefined,
        },
      ]}
    />
  );
}

/** How high the mascot asleep is, and how far under its middle the line ends: the drawing is stretched. */
export function bedOf({ mascot }: Pick<Places, 'mascot'>): { height: number; under: number } {
  const { height, down, asleep } = DIVE_LINE.end;
  const taller = mascot / down;
  return { height: asleep * taller, under: (height - down) * taller };
}

const styles = StyleSheet.create({
  page: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  piece: {
    position: 'absolute',
    opacity: QUIET,
  },
});
