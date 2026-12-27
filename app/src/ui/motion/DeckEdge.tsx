import { useLayoutEffect } from 'react';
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

const entering = timingOf('enter');

type Props = {
  /** Where it comes from: 3, deeper than its place, or 1 when a card came back over the pile. */
  comesFrom: 1 | 3;
  /** A card came back over the pile: it goes one place deeper, and is not seen there. */
  leaves: boolean;
  /** The one of the deck: how much of its way the pile has done under the finger. */
  lift: SharedValue<number>;
  /** The height of the deck: the one of the edge, until iOS tells its own. */
  height: number;
  /** How much the pile is fanned out; without it, it shows its lower edges (`CardDeck`). */
  fan?: ScrollDistance;
  /** Its colour; the one of a card by default. */
  colour?: string;
};

/**
 * The rest of the pile (living-review design D4): under the next card, the edge of one more, an empty
 * sheet. It takes its place when it is first drawn, out of nothing when it comes from deeper, and moves up
 * with the pile; the card that comes there is then drawn in its place.
 */
export function DeckEdge({ comesFrom, leaves, lift, height: deckHeight, fan, colour }: Props) {
  const theme = useTheme();
  const depth = useSharedValue<number>(comesFrom);
  const seen = useSharedValue(comesFrom === 3 ? 0 : 1);
  const height = useSharedValue(deckHeight);
  useLayoutEffect(() => {
    // Before the card now in front takes `lift` back: the pile goes on from where the finger had it.
    scheduleOnUI(() => {
      'worklet';
      depth.set(Math.max(0, depth.get() - lift.get()));
      depth.set(withTiming(leaves ? 3 : 2, entering));
      seen.set(withTiming(leaves ? 0 : 1, entering));
    });
  }, [depth, leaves, lift, seen]);
  const pose = useAnimatedStyle(() => {
    const deep = Math.max(0, depth.get() - lift.get());
    const high = height.get();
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
        pose,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  edge: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    transformOrigin: 'top',
  },
});
