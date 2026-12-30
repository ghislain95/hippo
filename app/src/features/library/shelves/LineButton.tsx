import { Pressable, StyleSheet } from 'react-native';

import { Pressable as OpeningPressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  disabled?: boolean;
  /** It opens a screen: it gives way under the finger. */
  opens?: boolean;
  onPress: () => void;
};

/** A button written on the page itself, beside or under the categories: « Organiser », « Tout replier ». */
export function LineButton({ label, disabled = false, opens = false, onPress }: Props) {
  const theme = useTheme();
  const Control = opens ? OpeningPressable : Pressable;
  return (
    <Control
      {...(opens ? { drop: null } : null)}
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
    </Control>
  );
}

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
  },
});
