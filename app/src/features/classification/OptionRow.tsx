import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** Opens another view: a chevron at its end. */
  opens?: boolean;
  /** The first row of its group, without a line above it. */
  first?: boolean;
};

/** A choice of a sheet's group: its check mark tells it is chosen. */
export function OptionRow({
  label,
  onPress,
  selected = false,
  disabled = false,
  opens = false,
  first = false,
}: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <ThemedText color={disabled ? 'textMuted' : 'text'} style={styles.label}>
        {label}
      </ThemedText>
      <View style={{ minWidth: theme.spacing.xl }}>
        {selected ? <Icon name="checkmark" size="body" color="accent" /> : null}
        {opens && !selected ? <Icon name="chevron.right" size="body" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flex: 1,
  },
});
