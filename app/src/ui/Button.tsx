import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  /** Filled with the accent, or a plain surface. */
  kind?: 'primary' | 'secondary';
};

/** A button with its text, at least 44 points high. */
export function Button({ label, onPress, kind = 'primary' }: Props) {
  const theme = useTheme();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: theme.sizes.target,
          marginTop: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: primary ? theme.colors.accent : theme.colors.border,
          backgroundColor: primary
            ? theme.colors.accent
            : pressed
              ? theme.colors.border
              : theme.colors.surface,
          opacity: primary && pressed ? 0.8 : 1,
        },
      ]}
    >
      <ThemedText
        weight="semibold"
        style={[styles.label, { color: primary ? theme.onAccent : theme.colors.text }]}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    textAlign: 'center',
  },
});
