import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  /** What VoiceOver says: the label, and the event it is about. */
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
};

/** A text button at the bottom of an event: « Ouvrir », « Annuler », « Autre média ». */
export function RowAction({ label, accessibilityLabel, disabled = false, onPress }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    justifyContent: 'center',
  },
});
