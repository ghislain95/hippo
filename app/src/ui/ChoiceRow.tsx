import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { itemCount } from './itemCount';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
  /** A subcategory, under its root. */
  nested?: boolean;
  /** Before the name: the dot of a category. */
  leading?: ReactNode;
};

/** One choice of a filter sheet, with its number of items. */
export function ChoiceRow({ label, count, selected, onPress, nested = false, leading }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${itemCount(count)}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          paddingRight: theme.spacing.lg,
          paddingLeft: nested ? theme.spacing.lg + theme.spacing.xl : theme.spacing.lg,
          borderBottomColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      {leading}
      <ThemedText weight={selected ? 'semibold' : 'regular'} style={styles.label}>
        {label}
      </ThemedText>
      <ThemedText size="callout" color="textMuted">
        {String(count)}
      </ThemedText>
      <View style={{ minWidth: theme.spacing.xl }}>
        {selected ? <Icon name="checkmark" size="body" color="accent" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flex: 1,
  },
});
