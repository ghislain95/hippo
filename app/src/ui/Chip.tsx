import { Pressable, StyleSheet, View } from 'react-native';

import type { CategoryFill } from '@/ui/colour';
import { Icon, type IconName } from '@/ui/Icon';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

type Props = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** What VoiceOver reads when the label is not a sentence (« Java & Spring 3 »). */
  accessibilityLabel?: string;
  hint?: string;
  /** Before its label. */
  icon?: IconName;
  /** A press removes it: a cross after its label. */
  removable?: boolean;
  /** Muted, and does nothing. */
  disabled?: boolean;
  /** The surface that bears it, when it is not the page: it has its two colours only. */
  over?: Pick<CategoryFill, 'fill' | 'on'>;
  testID?: string;
};

/** One choice of a line, or a filter above a list: its target is 44 points high, its pill less. */
export function Chip({
  label,
  onPress,
  selected = false,
  accessibilityLabel = label,
  hint,
  icon,
  removable = false,
  disabled = false,
  over,
  testID,
}: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  const { accent, border, surface, text } = theme.colors;
  const look = selected
    ? { fill: over?.on ?? accent, on: over?.fill ?? theme.onAccent, border: over?.on ?? accent }
    : { fill: over ? 'transparent' : surface, on: over?.on ?? text, border: over?.on ?? border };
  /** What fills it under the finger; null when it has no other colour to take, as a primary button. */
  const held = selected || over ? null : border;
  const color = disabled && !selected ? theme.colors.textMuted : look.on;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      accessibilityHint={hint}
      onPress={onPress}
      style={[styles.target, { minWidth: theme.sizes.target, minHeight: theme.sizes.target }]}
    >
      {({ pressed }) => (
        // Over a colour, its look at rest has no surface of its own.
        <Turned face={`${selected} ${disabled}`} solid={over === undefined}>
          <View
            testID="chip-pill"
            style={[
              styles.pill,
              {
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius,
                borderColor: look.border,
                backgroundColor: pressed && held !== null ? held : look.fill,
                opacity: pressed && held === null ? 0.8 : 1,
              },
            ]}
          >
            {icon === undefined ? null : <Icon name={icon} tintColor={color} />}
            <ThemedText size="callout" style={[styles.label, { color }]}>
              {label}
            </ThemedText>
            {removable ? <Icon name="xmark" tintColor={color} /> : null}
          </View>
        </Turned>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flexShrink: 1,
  },
});
