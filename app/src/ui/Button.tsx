import { StyleSheet } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Pressable } from './motion/Pressable';
import { useAccessibilityTextSize } from './textScale';
import { ThemedText } from './ThemedText';
import { themeFor, type TextColorName } from './theme/theme';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  /** Before its text. */
  icon?: IconName;
  /**
   * This icon in place of its text, which VoiceOver still says: beside a button that keeps its own. It
   * takes the room of its icon, whatever `fill`.
   */
  iconAlone?: IconName;
  /** Filled with ink, ivory in the dark theme; or a plain surface. */
  kind?: 'primary' | 'secondary';
  /** What VoiceOver says when the label alone is ambiguous (« Accepter Kubernetes »). */
  accessibilityLabel?: string;
  /** What a touch does, when its name does not say it, or why it does nothing. */
  accessibilityHint?: string;
  /** What it does is done, and a touch undoes it. */
  selected?: boolean;
  /** Of its text and icon, on a plain surface: what is done, or cannot be. */
  colour?: TextColorName;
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
 * A button with its text, or an icon for it, at least 44 points high. Its sides are thinner at the
 * accessibility text sizes, where a long word (« transcription ») would otherwise break in the middle.
 */
export function Button({
  label,
  onPress,
  icon: before,
  iconAlone,
  kind = 'primary',
  accessibilityLabel,
  accessibilityHint,
  selected,
  colour: own = 'text',
  disabled = false,
  fill,
  ground,
}: Props) {
  const theme = useTheme();
  const { colors, onAction } = ground === undefined ? theme : themeFor(ground);
  const thinSides = useAccessibilityTextSize() || fill !== undefined;
  const icon = iconAlone ?? before;
  const primary = kind === 'primary' && !disabled;
  const colour = disabled ? colors.textMuted : primary ? onAction : colors[own];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (iconAlone === undefined ? undefined : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      drop={primary ? onAction : colors.text}
      style={({ pressed }) => [
        styles.button,
        icon === undefined ? null : styles.withIcon,
        {
          gap: theme.spacing.sm,
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          marginTop: theme.spacing.sm,
          paddingHorizontal: thinSides ? theme.spacing.sm : theme.spacing.lg,
          flexGrow: fill === undefined || iconAlone !== undefined ? undefined : 1,
          flexBasis: fill === 'equal' && iconAlone === undefined ? 0 : undefined,
          paddingVertical: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: primary ? colors.action : colors.border,
          backgroundColor: primary ? colors.action : pressed ? colors.border : colors.surface,
          opacity: primary && pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon === undefined ? null : (
        <Icon name={icon} size="body" weight="semibold" tintColor={colour} />
      )}
      {iconAlone !== undefined ? null : (
        <ThemedText
          size={fill === undefined ? 'body' : 'callout'}
          weight="semibold"
          style={[styles.label, icon === undefined ? null : styles.beside, { color: colour }]}
        >
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  withIcon: {
    flexDirection: 'row',
  },
  label: {
    textAlign: 'center',
  },
  // Beside its icon, a long text goes on another line.
  beside: {
    flexShrink: 1,
  },
});
