import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { RowTexts, type RowContent } from './RowTexts';

type Props = Omit<RowContent, 'disabled'> & {
  /** What VoiceOver reads: the name, then what its texts and colours tell. */
  label: string;
  onPress: () => void;
  leading?: ReactNode;
};

/** A row that opens a topic, a source or a sheet. */
export function NewsRow({ label, onPress, leading, ...texts }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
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
      <RowTexts {...texts} />
      {large ? null : <Icon name="chevron.right" color="textMuted" size="caption" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
