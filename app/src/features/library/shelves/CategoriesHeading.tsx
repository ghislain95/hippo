import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** Whether a category is seen unfolded: « Tout replier » is then offered. */
  foldable: boolean;
  onFold: () => void;
  /** Opens « Organiser »; undefined when there is nothing to arrange. */
  onArrange?: () => void;
  /** While a management write waits. */
  arrangeDisabled?: boolean;
};

/**
 * « Catégories », and at its right « Tout replier », then « Organiser » (category-order design D13).
 * « Tout replier » keeps its room while it is not offered, unseen and unread: the heading has one
 * height at every text size, and nothing above a row just unfolded moves it (library-shelves design
 * D8).
 */
export function CategoriesHeading({ foldable, onFold, onArrange, arrangeDisabled = false }: Props) {
  const theme = useTheme();
  const room = { columnGap: theme.spacing.lg };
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
      <Title size="subheading" accessibilityRole="header">
        Catégories
      </Title>
      <View style={[styles.buttons, room]}>
        <View
          style={{ opacity: foldable ? 1 : 0 }}
          pointerEvents={foldable ? 'auto' : 'none'}
          accessibilityElementsHidden={!foldable}
          importantForAccessibility={foldable ? 'auto' : 'no-hide-descendants'}
        >
          <HeadingButton label="Tout replier" disabled={!foldable} onPress={onFold} />
        </View>
        {onArrange === undefined ? null : (
          <HeadingButton label="Organiser" disabled={arrangeDisabled} onPress={onArrange} />
        )}
      </View>
    </View>
  );
}

type ButtonProps = { label: string; disabled: boolean; onPress: () => void };

function HeadingButton({ label, disabled, onPress }: ButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  buttons: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  button: {
    justifyContent: 'center',
  },
});
