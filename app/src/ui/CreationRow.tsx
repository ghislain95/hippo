import { StyleSheet } from 'react-native';

import { Icon } from './Icon';
import { Pressable } from './motion/Pressable';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  /** « Créer « Podcast » ». */
  label: string;
  onPress: () => void;
  /** The only row of its surface, without a line above it. */
  first?: boolean;
  /** Muted, and does nothing. */
  disabled?: boolean;
};

/** The last row of a list, which creates one more. */
export function CreationRow({ label, onPress, first = false, disabled }: Props) {
  const theme = useTheme();
  const colour = disabled === true ? 'textMuted' : 'accent';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.shelf,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <Icon name="plus" size="body" color={colour} />
      <ThemedText color={colour} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  // Beside its icon, a long label goes on another line at the largest text sizes.
  label: {
    flexShrink: 1,
  },
});
