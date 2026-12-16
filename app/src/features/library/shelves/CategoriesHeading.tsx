import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** Whether a category is seen unfolded: « Tout replier » is then offered. */
  foldable: boolean;
  onFold: () => void;
};

/**
 * « Catégories », and « Tout replier » at its right. The button keeps its room while it is not
 * offered, unseen and unread: the heading has one height at every text size, and nothing above a
 * row just unfolded moves it (library-shelves design D8).
 */
export function CategoriesHeading({ foldable, onFold }: Props) {
  const theme = useTheme();
  return (
    <View
      testID="categories-heading"
      style={[
        styles.heading,
        {
          columnGap: theme.spacing.md,
          minHeight: theme.sizes.target,
          marginHorizontal: theme.spacing.xs,
        },
      ]}
    >
      <ThemedText size="subheading" weight="bold" accessibilityRole="header">
        Catégories
      </ThemedText>
      <View
        style={{ opacity: foldable ? 1 : 0 }}
        pointerEvents={foldable ? 'auto' : 'none'}
        accessibilityElementsHidden={!foldable}
        importantForAccessibility={foldable ? 'auto' : 'no-hide-descendants'}
      >
        <Pressable
          accessibilityRole="button"
          disabled={!foldable}
          onPress={onFold}
          style={({ pressed }) => [
            styles.fold,
            { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <ThemedText size="callout" color="accent">
            Tout replier
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  fold: {
    justifyContent: 'center',
  },
});
