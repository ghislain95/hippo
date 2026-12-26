import type { Ref } from 'react';
import { TextInput, type TextInputInstance } from 'react-native';

import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Why its text cannot be saved, said under it. */
  error: string | null;
  /**
   * Its smallest and largest heights, in rows of a target: a longer text scrolls inside it, so that
   * what follows, « Privé », stays near above the keyboard.
   */
  rows: readonly [min: number, max: number];
  /** Opens the keyboard as soon as it is drawn. */
  autoFocus?: boolean;
  /** Keeps its text, which cannot be changed (a capture being kept). */
  disabled: boolean;
  /** To give it the focus, or to place its cursor. */
  ref?: Ref<TextInputInstance>;
};

/** A text of several lines of a sheet, written or dictated with the iOS keyboard. */
export function TextArea({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  rows: [min, max],
  autoFocus = false,
  disabled,
  ref,
}: Props) {
  const theme = useTheme();
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      accessibilityHint={error ?? undefined}
      value={value}
      onChangeText={onChangeText}
      editable={!disabled}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.textMuted}
      multiline
      autoFocus={autoFocus}
      textAlignVertical="top"
      style={{
        minHeight: theme.sizes.target * min,
        maxHeight: theme.sizes.target * max,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        fontSize: theme.textSizes.body,
        color: theme.colors.text,
      }}
    />
  );
}
