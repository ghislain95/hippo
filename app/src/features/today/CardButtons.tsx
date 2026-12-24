import { StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { ItemAction } from './itemActions';

/**
 * How long, once a button is pressed, neither the block (`ReadingBlock`) nor the « Annuler » of its
 * message takes a touch: more than between the two of a double touch, less than between two that are
 * meant.
 */
export const REST_MS = 400;

type Props = {
  /** What a swipe to each side does; null for a side that does nothing. */
  sides: Record<'right' | 'left', ItemAction | null>;
  /** The inner margin of the card, whose text the first icon is under. */
  margin: number;
  onPress: (action: ItemAction) => void;
};

/**
 * The buttons under a card of « À lire » (RG-137, today-scene design D11): the action of each side of
 * its swipe, by the icon and the word the swipe shows; nothing when neither side has any. The first is
 * on the leading side, which a swipe to the right uncovers. One passes under the other when both do
 * not fit. VoiceOver never meets them: the card offers it every action.
 *
 * Written on the page, without a frame (so not a `Button`): the card is the object, they are its foot.
 */
export function CardButtons({ sides, margin, onPress }: Props) {
  const theme = useTheme();
  // Keyed by its side: both may do the same action.
  const buttons = (['right', 'left'] as const).flatMap((side) => {
    const action = sides[side];
    return action === null ? [] : [{ side, action }];
  });
  return buttons.length === 0 ? null : (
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
          onPress={() => onPress(action)}
          style={({ pressed }) => [
            styles.button,
            {
              minHeight: theme.sizes.target,
              columnGap: theme.spacing.sm,
              paddingHorizontal: margin,
              // Within the 44 points, until the largest texts.
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.control,
              backgroundColor: pressed ? theme.colors.soft : undefined,
            },
          ]}
        >
          {/* Pinned, it shows the state: the swipe shows what it does, a pin struck out. */}
          {action.key === 'unpin' ? (
            <Icon name="pin.fill" size="callout" color="accent" />
          ) : (
            <Icon name={action.icon} size="callout" />
          )}
          <ThemedText size="callout" weight="semibold" style={styles.name}>
            {action.word}
          </ThemedText>
        </Pressable>
      ))}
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
  name: {
    flexShrink: 1,
  },
});
