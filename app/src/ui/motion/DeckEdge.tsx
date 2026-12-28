import { useEffect, useLayoutEffect, useRef } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';

import { timingOf } from './movements';
import { behindAt, scaleAt } from './pile';
import type { ScrollDistance } from './scroll';
import { lastDepthOf, shuffleAt, timeOf, type Seat } from './shuffle';
import { ShuffleStrip } from './ShuffleStrip';
import type { Shuffle, ShuffleClock } from './useShuffle';

const entering = timingOf('enter');

type Props = {
  /** Where it comes from: 3, deeper than its place, or 1 when a card came back over the pile. */
  comesFrom: 1 | 3;
  /** How deep it goes: 2; or 3, where it is not seen, once a card came back over the pile. */
  place: 2 | 3;
  /** The one of the deck: how much of its way the pile has done under the finger. */
  lift: SharedValue<number>;
  /** The height of the deck: the one of the edge, until iOS tells its own. */
  height: number;
  /** How much the pile is fanned out; without it, it shows its lower edges (`CardDeck`). */
  fan?: ScrollDistance;
  /** Its colour; the one of a card by default. */
  colour?: string;
  /** While the pile steps aside (`shuffle.ts`), as a card of the deck: null at rest. */
  seat: Seat | null;
  deck: { width: number; height: number };
  shuffle: Shuffle | null;
  clock: ShuffleClock;
  level: number | undefined;
  strip: string | undefined;
};

/**
 * The rest of the pile (living-review design D4): under the next card, the edge of one more, an empty
 * sheet. It takes its place when it is first drawn, out of nothing when it comes from deeper, and moves up
 * with the pile; the card that comes there is then drawn in its place.
 */
export function DeckEdge({
  comesFrom,
  place,
  lift,
  height: deckHeight,
  fan,
  colour,
  seat,
  deck,
  shuffle,
  clock,
  level,
  strip,
}: Props) {
  const theme = useTheme();
  /** How deep it ends in the pile that steps aside, whose seats hold its way there. */
  const sits = seat === null ? null : lastDepthOf(seat);
  const depth = useSharedValue<number>(sits ?? comesFrom);
  const seen = useSharedValue(sits === null && comesFrom === 3 ? 0 : 1);
  const satIn = useRef<Shuffle | null>(null);
  const height = useSharedValue(deckHeight);
  useLayoutEffect(() => {
    const starts = shuffle !== null && satIn.current !== shuffle && sits !== null;
    // In a seat, that one tells how much it is seen.
    const hidden = place === 3 && sits === null;
    // Before the card now in front takes `lift` back: the pile goes on from where the finger had it.
    scheduleOnUI(() => {
      'worklet';
      depth.set(Math.max(0, depth.get() - lift.get()));
      if (!starts) {
        depth.set(withTiming(place, entering));
      }
      seen.set(withTiming(hidden ? 0 : 1, entering));
    });
  }, [depth, lift, place, seen, shuffle, sits]);
  const { progress, floor } = clock;
  const pose = useAnimatedStyle(() => {
    const deep = Math.max(0, depth.get() - lift.get());
    const high = height.get();
    if (seat !== null && sits !== null) {
      const t = timeOf(seat.way, progress.get());
      const { x, y, turn, scale, opacity } = shuffleAt(
        seat,
        t,
        floor.get(),
        deck,
        high,
        deep - sits,
      );
      return {
        opacity,
        transform: [
          { translateY: y },
          { translateX: x },
          { rotate: `${turn}deg` },
          { translateY: 0 },
          { scale },
        ],
      };
    }
    const { lower, turn } = behindAt(deep, high, fan === undefined ? null : fan.get());
    return {
      opacity: seen.get(),
      transform: [
        { translateY: lower },
        // It turns around its centre, as the cards do.
        { translateY: high / 2 },
        { rotate: `${turn}deg` },
        { translateY: -high / 2 },
        { scale: scaleAt(deep) },
      ],
    };
  });
  // With the function of the style above, no sooner: the one before would put it this deep at once.
  useEffect(() => {
    const starts = shuffle !== null && satIn.current !== shuffle;
    satIn.current = shuffle;
    if (starts && sits !== null) {
      scheduleOnUI(() => {
        'worklet';
        depth.set(sits);
        depth.set(withTiming(place, entering));
      });
    }
  }, [depth, place, shuffle, sits]);
  return (
    <Animated.View
      {...DECORATION}
      testID="deck-edge"
      onLayout={({ nativeEvent: { layout } }: LayoutChangeEvent) => height.set(layout.height)}
      style={[
        styles.edge,
        {
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: colour ?? theme.colors.surface,
        },
        level === undefined ? null : { zIndex: level },
        pose,
      ]}
    >
      {seat === null || strip === undefined ? null : (
        <ShuffleStrip colour={strip} way={seat.way} clock={clock} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    transformOrigin: 'top',
  },
});
