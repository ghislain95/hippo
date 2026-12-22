import type { Ref } from 'react';
import { ActivityIndicator, StyleSheet, type ViewInstance } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** In red: it stops or cuts something. */
  destructive?: boolean;
  disabled?: boolean;
  /** Its answer is awaited: a spinner before its label. */
  waiting?: boolean;
  /** To give it VoiceOver's focus. */
  ref?: Ref<ViewInstance>;
};

/** A gesture of the watch, as a row of a group. */
export function ActionRow({
  label,
  onPress,
  icon,
  destructive = false,
  disabled = false,
  waiting = false,
  ref,
}: Props) {
  const theme = useTheme();
  const colour = disabled ? 'textMuted' : destructive ? 'danger' : 'accent';
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: waiting }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          backgroundColor: pressed ? theme.colors.border : undefined,
        },
      ]}
    >
      {waiting ? <ActivityIndicator color={theme.colors.textMuted} /> : null}
      {icon === undefined || waiting ? null : <Icon name={icon} size="body" color={colour} />}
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
  label: {
    flexShrink: 1,
  },
});
