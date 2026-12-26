import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { useCardPlace, useCardSize } from '@/ui/motion/useCardPlace';
import { useTheme } from '@/ui/theme/useTheme';

import { CURVES_RATIO } from './cardLook';
import type { Lay } from './cards';

/** Where a card is among the others, that move on the UI thread (`useFollowedCards`). */
export type Moving = {
  place: ScrollDistance;
  /** Its own place, from 0. */
  card: number;
};

type PlaceProps = Moving & {
  lay: Lay;
  /** The nearest to its place: the one that is touched and read by VoiceOver. */
  inFront: boolean;
  /** The colour of its head; null for the last card, which has none. */
  ground: string | null;
  /** Null for a card far from the screen: its place, its surface and `ground` (news-cards design D3). */
  children: ReactNode;
};

/**
 * The place of a card among the others, and its surface, from under the bar to the bottom of the screen
 * (news-cards design D2): it reaches its size as it comes in front. Empty, it is not drawn again while the
 * others go by: an edition has thirty.
 */
export const CardPlace = memo(function CardPlace({
  lay,
  place,
  card,
  inFront,
  ground,
  children,
}: PlaceProps) {
  const theme = useTheme();
  const size = useCardSize(useCardPlace(place, card));
  return (
    <View testID="story-place" style={{ width: lay.interval, paddingHorizontal: lay.gap / 2 }}>
      <Animated.View
        testID="story-card"
        pointerEvents={inFront ? 'auto' : 'none'}
        accessibilityElementsHidden={!inFront}
        importantForAccessibility={inFront ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
          },
          size,
        ]}
      >
        {children ??
          (ground === null ? null : (
            <View testID="card-ground" style={[styles.ground, { backgroundColor: ground }]} />
          ))}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    // Its scroll stops at its round corners.
    overflow: 'hidden',
  },
  ground: {
    aspectRatio: CURVES_RATIO,
  },
});
