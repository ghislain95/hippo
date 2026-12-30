import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { BarControl } from './BarControl';

type Props = {
  kind: 'glass' | 'ink';
  icon: IconName;
  label: string;
  /** As wide as the one beside it, `even` too, whatever their texts. */
  even?: boolean;
  /** Nothing else is in its bar: its sides are wider, for a text on two lines. */
  alone?: boolean;
  /** Its icon alone, for one that says it all: its label is left to VoiceOver. */
  wordless?: boolean;
  /** Muted, and does nothing. */
  disabled?: boolean;
  /** What VoiceOver says when the label alone is ambiguous. */
  accessibilityLabel?: string;
  /** What it is on, when that is not the page: deep water is dark in the light theme too. */
  ground?: 'light' | 'dark';
  onPress: () => void;
  /** Where it is in its bar. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * A button of a `FloatingBar`, with an icon and its text. It takes the room its text needs and grows
 * into what is left; a text too long goes to a second line, never cut.
 */
export function BarButton({
  kind,
  icon,
  label,
  even = false,
  alone = false,
  wordless = false,
  disabled = false,
  // Said, not read from what is written: that is there twice while it turns.
  accessibilityLabel = label,
  ground,
  onPress,
  onLayout,
}: Props) {
  const theme = useTheme();
  const { colors, onAction } = ground === undefined ? theme : themeFor(ground);
  const colour = disabled ? colors.textMuted : kind === 'ink' ? onAction : colors.text;
  return (
    <BarControl
      kind={kind}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      ground={ground}
      onPress={onPress}
      onLayout={onLayout}
      style={[styles.button, even ? styles.even : null]}
      contentStyle={{
        // On two lines, its icon and its text would reach the round ends of the pill; beside another
        // button, the text needs the room.
        paddingHorizontal: alone ? theme.spacing.lg : theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
      }}
    >
      <Turned face={`${icon} ${label} ${disabled}`} style={styles.content}>
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <Icon name={icon} size="callout" weight="semibold" tintColor={colour} />
          {wordless ? null : (
            <ThemedText size="callout" weight="semibold" style={[styles.label, { color: colour }]}>
              {label}
            </ThemedText>
          )}
        </View>
      </Turned>
    </BarControl>
  );
}

const styles = StyleSheet.create({
  button: {
    flexGrow: 1,
    flexShrink: 1,
  },
  even: {
    flexBasis: 0,
  },
  content: {
    alignItems: 'center',
    flexShrink: 1,
    justifyContent: 'center',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
