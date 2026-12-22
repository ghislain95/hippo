import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { RowTexts, type RowContent } from './RowTexts';

type Props = RowContent & {
  /** What VoiceOver reads: the name, then what its texts and colours tell. */
  label: string;
  hint?: string;
  onPress: () => void;
  leading?: ReactNode;
  /** « plus » for a proposal, a chevron otherwise. */
  trailing?: IconName;
};

/** A row that opens a topic, a source or a sheet. */
export function NewsRow({
  label,
  hint,
  onPress,
  leading,
  trailing = 'chevron.right',
  disabled = false,
  ...texts
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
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
      {leading}
      <RowTexts {...texts} disabled={disabled} />
      {large ? null : (
        <Icon
          name={trailing}
          color={trailing === 'plus' && !disabled ? 'accent' : 'textMuted'}
          size={trailing === 'plus' ? 'body' : 'caption'}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
