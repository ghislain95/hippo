import type { ReactNode } from 'react';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { RowWords, useRowStyle } from './SettingsRow';
import { PENDING_LABEL, PENDING_VALUE } from './texts';

type Props = {
  icon: ReactNode;
  label: string;
  /** Its value; null until it is read, or when it cannot be. */
  value: string | null;
  /** Why it cannot be changed now; null when it can. */
  disabledBecause?: string | null;
  onPress: () => void;
};

/** A row of Réglages that names a choice, its value and a chevron, opening the choice's sheet. */
export function SettingsValueRow({ icon, label, value, disabledBecause = null, onPress }: Props) {
  const disabled = disabledBecause !== null;
  const theme = useTheme();
  const row = useRowStyle();
  // At the accessibility sizes, the chevron goes: the value wraps under the name, never cut.
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${value ?? PENDING_LABEL}`}
      accessibilityHint={disabledBecause ?? undefined}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [row, { backgroundColor: pressed ? theme.colors.border : undefined }]}
    >
      {icon}
      <RowWords>
        <ThemedText color={disabled ? 'textMuted' : 'text'}>{label}</ThemedText>
        <ThemedText color="textMuted">{value ?? PENDING_VALUE}</ThemedText>
      </RowWords>
      {large ? null : <Icon name="chevron.right" />}
    </Pressable>
  );
}
