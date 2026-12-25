import { StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { BarControl } from './BarControl';

type Props = {
  kind: 'glass' | 'ink';
  icon: IconName;
  label: string;
  /** As wide as the one beside it, `even` too, whatever their texts. */
  even?: boolean;
  onPress: () => void;
};

/**
 * A button of a `FloatingBar`, with an icon and its text. It takes the room its text needs and grows
 * into what is left; a text too long goes to a second line, never cut.
 */
export function BarButton({ kind, icon, label, even = false, onPress }: Props) {
  const theme = useTheme();
  const colour = kind === 'ink' ? theme.onAction : theme.colors.text;
  return (
    <BarControl
      kind={kind}
      onPress={onPress}
      style={[styles.button, even ? styles.even : null]}
      contentStyle={{
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
      }}
    >
      <Icon name={icon} size="callout" weight="semibold" tintColor={colour} />
      <ThemedText size="callout" weight="semibold" style={[styles.label, { color: colour }]}>
        {label}
      </ThemedText>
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
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
