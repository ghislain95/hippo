import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

import { ChosenLayer } from '../ChosenLayer';
import { likeParent } from './cardTexts';

type Props = {
  /** « Couleur », « Icône ». */
  title: string;
  /** The one directly above the category, whose choice it can follow; null without any. */
  parentName: string | null;
  /** It follows it: nothing of its own was chosen. */
  follows: boolean;
  onFollow: () => void;
  /** Nothing is chosen while the card is being sent. */
  disabled: boolean;
  children: ReactNode;
};

/**
 * A grid of the card of a category under its title, at whose end « Comme Voyages » takes the choice of
 * the one above (category-card design D5). It never scrolls sideways.
 */
export function ChoiceGrid({ title, parentName, follows, onFollow, disabled, children }: Props) {
  const { colors, onAction, sizes, spacing } = useTheme();
  const borderRadius = usePillRadius();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={[styles.head, { columnGap: spacing.md, minHeight: sizes.target }]}>
        <ThemedText accessibilityRole="header" size="body" weight="semibold">
          {title}
        </ThemedText>
        {parentName === null ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={likeParent(parentName)}
            // The same words stand at the end of both titles.
            accessibilityHint={title}
            accessibilityState={{ selected: follows, disabled }}
            disabled={disabled}
            onPress={onFollow}
            style={({ pressed }) => [
              styles.follow,
              {
                minHeight: sizes.target,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderRadius,
                borderColor: colors.border,
                backgroundColor: pressed && !follows ? colors.border : colors.surface,
              },
            ]}
          >
            <ChosenLayer
              chosen={follows}
              edge={StyleSheet.hairlineWidth}
              style={{ borderRadius, backgroundColor: colors.action }}
            />
            <ThemedText
              size="callout"
              weight="semibold"
              style={{ color: follows ? onAction : colors.text }}
            >
              {likeParent(parentName)}
            </ThemedText>
          </Pressable>
        )}
      </View>
      <View style={[styles.grid, { gap: spacing.sm }]}>{children}</View>
    </View>
  );
}

/**
 * How wide a cell is in a grid of `columns` between the sides of the card: fewer columns at the
 * accessibility text sizes and on a narrow window, never one that a finger would miss.
 */
export function useCellWidth(columns: number): number {
  const { sizes, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const room = width - 2 * spacing.lg;
  const most = Math.floor((room + spacing.sm) / (sizes.target + spacing.sm));
  const shown = Math.min(large ? columns - 1 : columns, most);
  // A hair less: rounded up, the last one would go to the next line.
  return Math.floor((room - (shown - 1) * spacing.sm) / shown);
}

const styles = StyleSheet.create({
  head: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  follow: {
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
