import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = { label: string; disabled?: boolean; onPress: () => void };

/** A button written on the page itself, beside or under the categories: « Organiser », « Tout replier ». */
export function LineButton({ label, disabled = false, onPress }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
  },
});
