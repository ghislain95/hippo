import { TextInput } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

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
};

/** A text of several lines of the Capture sheet, written or dictated with the iOS keyboard. */
export function TextArea({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  rows: [min, max],
  autoFocus = false,
  disabled,
}: Props) {
  const theme = useTheme();
  return (
    <TextInput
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
