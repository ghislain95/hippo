import { StyleSheet } from 'react-native';

import { Pressable } from './motion/Pressable';
import { useAccessibilityTextSize } from './textScale';
import { ThemedText } from './ThemedText';
import { themeFor } from './theme/theme';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  /** Filled with ink, ivory in the dark theme; or a plain surface. */
  kind?: 'primary' | 'secondary';
  /** What VoiceOver says when the label alone is ambiguous (« Accepter Kubernetes »). */
  accessibilityLabel?: string;
  /** Muted, and does nothing (a write waits). */
  disabled?: boolean;
  /**
   * In a row of buttons: `equal` shares the row in equal widths, `grow` takes the room its text
   * needs and grows into what is left (where the row wraps). Its text is then a size smaller.
   */
  fill?: 'equal' | 'grow';
  /** What it is on, when that is not the page: deep water is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

/**
 * A button with its text, at least 44 points high. Its sides are thinner at the accessibility text
 * sizes, where a long word (« transcription ») would otherwise break in the middle.
 */
export function Button({
  label,
  onPress,
  kind = 'primary',
  accessibilityLabel,
  disabled = false,
  fill,
  ground,
}: Props) {
  const theme = useTheme();
  const { colors, onAction } = ground === undefined ? theme : themeFor(ground);
  const thinSides = useAccessibilityTextSize() || fill !== undefined;
  const primary = kind === 'primary' && !disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      drop={primary ? onAction : colors.text}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: theme.sizes.target,
          marginTop: theme.spacing.sm,
          paddingHorizontal: thinSides ? theme.spacing.sm : theme.spacing.lg,
          flexGrow: fill === undefined ? undefined : 1,
          flexBasis: fill === 'equal' ? 0 : undefined,
          paddingVertical: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: primary ? colors.action : colors.border,
          backgroundColor: primary ? colors.action : pressed ? colors.border : colors.surface,
          opacity: primary && pressed ? 0.8 : 1,
        },
      ]}
    >
      <ThemedText
        size={fill === undefined ? 'body' : 'callout'}
        weight="semibold"
        style={[
          styles.label,
          {
            color: disabled ? colors.textMuted : primary ? onAction : colors.text,
          },
        ]}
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
