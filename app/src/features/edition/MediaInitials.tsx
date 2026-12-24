import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** How many media a line shows by their initial. */
const SHOWN = 3;

/** A leading article, which every other medium shares: « Le », « La », « Les », « L' », « The ». */
const ARTICLE = /^(?:(?:le|la|les|the)\s+|l['’]\s*)(?=[\p{L}\p{N}])/iu;

/**
 * The initial of a medium: the first letter or digit of its name but a leading article, capital
 * (« La Dune » is « D »); of the name itself when it is the article alone.
 */
export function initialOf(media: string): string {
  const name = media.replace(/^[^\p{L}\p{N}]+/u, '');
  const told = name.replace(ARTICLE, '');
  return (told.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toLocaleUpperCase('fr');
}

/**
 * The initials of three of the media of an event, each in a round, overlapping (edition-redesign
 * design D12), on the page. Decorative: the line says how many media tell it.
 */
export function MediaInitials({ media }: { media: readonly string[] }) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const size = theme.sizes.initial * fontScale;
  return (
    <View
      testID="media-initials"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      {media.slice(0, SHOWN).map((name, index) => (
        <View
          key={name}
          style={[
            styles.initial,
            {
              width: size,
              height: size,
              borderRadius: theme.radius.pill,
              marginLeft: index === 0 ? 0 : -theme.spacing.xs,
              borderColor: theme.colors.background,
              backgroundColor: theme.colors.soft,
            },
          ]}
        >
          <ThemedText size="caption" weight="semibold" color="textMuted">
            {initialOf(name)}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  initial: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
