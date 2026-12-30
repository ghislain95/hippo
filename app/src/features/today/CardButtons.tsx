import { StyleSheet, View } from 'react-native';

import type { ItemAction } from '@/features/item-actions/itemActions';
import { NEXT_CARD, ofCards } from '@/ui/deckTexts';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Turned } from '@/ui/motion/Turned';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { Way } from './pileOrder';

/**
 * How long, once a button of an action is pressed, neither the block (`ReadingBlock`) nor the « Annuler » of its
 * message takes a touch: more than between the two of a double touch, less than between two that are
 * meant.
 */
export const REST_MS = 400;

type Props = {
  /** What a swipe to each side does; null for a side that does nothing. */
  sides: Record<Way, ItemAction | null>;
  /** The place of the card in front, and how many there are; null when it is alone. */
  place: { place: number; count: number } | null;
  onPress: (action: ItemAction, side: Way) => void;
  /** To the next card. */
  onNext: () => void;
};

/**
 * The buttons under the pile of « À lire », for the card in front (RG-137, today-pile design D4): the
 * action of each side of its swipe, by its icon and its word, then its place, « 1 sur 5 », which brings
 * the next card. The first is that of a swipe to the right. One passes under the other when all do not
 * fit. VoiceOver never meets them: the card offers it every action, and says its place.
 *
 * Written on the page, without a frame (so not a `Button`): the card is the object, they are its foot.
 */
export function CardButtons({ sides, place, onPress, onNext }: Props) {
  const theme = useTheme();
  const height = {
    minHeight: theme.sizes.target,
    // Within the 44 points, until the largest texts.
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.control,
  };
  // Keyed by its side: both may do the same action.
  const buttons = (['right', 'left'] as const).flatMap((side) => {
    const action = sides[side];
    return action === null ? [] : [{ side, action }];
  });
  return buttons.length === 0 && place === null ? null : (
    <View
      testID="card-buttons"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      {buttons.map(({ side, action }) => (
        <Pressable
          key={side}
          accessibilityRole="button"
          onPress={() => onPress(action, side)}
          style={({ pressed }) => [
            styles.button,
            height,
            {
              // The first icon is under the text of the card.
              paddingHorizontal: theme.spacing.lg,
              backgroundColor: pressed ? theme.colors.soft : undefined,
            },
          ]}
        >
          <Turned face={action.key} style={styles.name}>
            <View style={[styles.button, { columnGap: theme.spacing.sm }]}>
              {/* Pinned, it shows the state: the swipe shows what it does, a pin struck out. */}
              {action.key === 'unpin' ? (
                <Icon name="pin.fill" size="callout" color="accent" />
              ) : (
                <Icon name={action.icon} size="callout" />
              )}
              <ThemedText size="callout" weight="semibold" style={styles.name}>
                {action.word}
              </ThemedText>
            </View>
          </Turned>
        </Pressable>
      ))}
      {place === null ? null : (
        <Pressable
          testID="reading-next"
          accessibilityRole="button"
          accessibilityLabel={NEXT_CARD}
          onPress={onNext}
          style={({ pressed }) => [
            styles.button,
            styles.next,
            height,
            {
              columnGap: theme.spacing.xs,
              paddingLeft: theme.spacing.sm,
              paddingRight: theme.spacing.md,
              backgroundColor: pressed ? theme.colors.soft : undefined,
            },
          ]}
        >
          <RollingNumber
            testID="reading-place"
            value={place.place}
            after={ofCards(place.count)}
            size="callout"
            color="textMuted"
          />
          <Icon name="chevron.right" size="callout" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  next: {
    marginLeft: 'auto',
  },
  name: {
    flexShrink: 1,
  },
});
