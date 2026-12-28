import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  /** Before its label. */
  icon: IconName;
  /** Muted, and does nothing: there is nothing before the first card. */
  disabled?: boolean;
  /** What it is on, when that is not the page: a night sky is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

/** A gesture of the review written as a text, its touch area 44 points at least. */
export function TextAction({ label, onPress, icon, disabled = false, ground }: Props) {
  const theme = useTheme();
  const { colors } = ground === undefined ? theme : themeFor(ground);
  const colour = disabled ? colors.textMuted : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          minWidth: theme.sizes.target,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <Icon name={icon} size="callout" tintColor={colour} />
      <ThemedText size="callout" style={[styles.label, { color: colour }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flexShrink: 1,
  },
});
