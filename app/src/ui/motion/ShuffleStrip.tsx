import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';

import { openAt, timeOf, type ShuffleWay } from './shuffle';
import type { ShuffleClock } from './useShuffle';

/** How high it is, in points: what shows of a card behind another in the pile aside is hardly more. */
const HEIGHT = 14;

type Props = {
  colour: string;
  way: ShuffleWay;
  clock: ShuffleClock;
};

/** The lower edge of a card in its colour, seen as much as the pile is aside (review-later design D5). */
export function ShuffleStrip({ colour, way, clock: { progress, floor } }: Props) {
  const theme = useTheme();
  const seen = useAnimatedStyle(() => ({
    opacity: openAt(way, timeOf(way, progress.get()), floor.get()),
  }));
  return (
    <View {...DECORATION} style={[styles.card, { borderRadius: theme.radius.card }]}>
      <Animated.View
        testID="shuffle-strip"
        style={[styles.strip, { backgroundColor: colour }, seen]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Clipped by the corners of the card.
  card: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  strip: {
    bottom: 0,
    height: HEIGHT,
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
