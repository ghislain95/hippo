import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** What it does is running: a wheel takes the place of its icon. */
  busy: boolean;
  disabled: boolean;
  /** Why it does nothing. */
  hint?: string;
};

/** A row of Réglages that does something: its icon, or a wheel while it runs, then its words. */
export function SettingsAction({ icon, label, onPress, busy, disabled, hint }: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const colour = disabled ? 'textMuted' : 'accent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing.sm,
        minHeight: theme.sizes.target,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        backgroundColor: pressed ? theme.colors.border : undefined,
      })}
    >
      {/* One width for both: the words do not move when the wheel comes. */}
      <View
        testID="action-icon"
        style={[styles.icon, { width: theme.textSizes.subheading * fontScale }]}
      >
        {busy ? (
          <ActivityIndicator testID="action-wheel" color={theme.colors.textMuted} />
        ) : (
          <Icon name={icon} size="body" color={colour} />
        )}
      </View>
      <ThemedText color={colour} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignItems: 'center',
  },
  label: {
    flexShrink: 1,
  },
});
