import { StyleSheet } from 'react-native';

import { Icon } from './Icon';
import { Pressable } from './motion/Pressable';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  value: string;
  onPress: () => void;
  /** The first row of its group, without a line above it. */
  first?: boolean;
};

/** A row of a sheet in steps: what it names, its value, and a chevron to its choices. */
export function ValueRow({ label, value, onPress, first = false }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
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
      <ThemedText>{label}</ThemedText>
      <ThemedText color="textMuted" style={styles.value}>
        {value}
      </ThemedText>
      <Icon name="chevron.right" size="body" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  value: {
    flex: 1,
    textAlign: 'right',
  },
});
