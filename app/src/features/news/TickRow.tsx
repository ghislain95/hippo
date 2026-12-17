import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { RowTexts, type RowContent } from './RowTexts';

type Props = RowContent & {
  label: string;
  ticked: boolean;
  onPress: () => void;
  /** Its change waits for the server. */
  waiting?: boolean;
  leading?: ReactNode;
};

/** A topic or a source with its tick: the whole row is the target. */
export function TickRow({
  label,
  ticked,
  onPress,
  waiting = false,
  leading,
  disabled = false,
  ...texts
}: Props) {
  const theme = useTheme();
  // At the accessibility sizes, the tick goes under the name, which keeps its words whole.
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: ticked, disabled, busy: waiting }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        large ? styles.column : styles.row,
        {
          gap: large ? theme.spacing.sm : theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          backgroundColor: pressed ? theme.colors.border : undefined,
        },
      ]}
    >
      {leading}
      <RowTexts {...texts} disabled={disabled} />
      <Icon
        name={ticked ? 'checkmark.circle.fill' : 'circle'}
        size="subheading"
        color={ticked && !disabled ? 'accent' : 'textMuted'}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  column: {
    alignItems: 'flex-start',
  },
});
