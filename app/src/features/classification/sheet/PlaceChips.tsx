import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { pathOf } from '@/features/offline/categoryTree';
import { Chip } from '@/ui/Chip';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import type { PlacesShown } from '../creation';
import { filingTexts, placeText } from '../filingTexts';
import { oneLine } from '../names';

type Props = {
  where: PlacesShown;
  /** Muted, and chooses nothing. */
  disabled: boolean;
  onPick: (place: number | null) => void;
  onElsewhere: () => void;
};

/**
 * Where a new category can go (filing-sheet design D5): one line that scrolls sideways, or one under the
 * other at the accessibility sizes. The line does not move under the finger that chooses.
 */
export function PlaceChips({ where, disabled, onPick, onElsewhere }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { width } = useWindowDimensions();
  const over = { fill: theme.colors.surface, on: theme.colors.text };
  // A deep path goes on two lines rather than out of the screen.
  const widest = { maxWidth: width - 4 * theme.spacing.xl };

  const chips = (
    <>
      {where.places.map((place) => {
        const id = place?.category.id ?? null;
        return (
          <View key={id ?? 'first'} style={large ? null : widest}>
            <Chip
              label={placeText(
                place === null ? null : oneLine(pathOf(place.category, place.parents)),
              )}
              selected={id === where.chosen}
              over={over}
              disabled={disabled}
              onPress={() => onPick(id)}
            />
          </View>
        );
      })}
      {where.hasMore ? (
        <Chip label={filingTexts.elsewhere} over={over} disabled={disabled} onPress={onElsewhere} />
      ) : null}
    </>
  );
  const space = { gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg };

  return large ? (
    <View testID="places" style={[styles.column, space]}>
      {chips}
    </View>
  ) : (
    <ScrollView
      testID="places"
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={space}
    >
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  column: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
});
