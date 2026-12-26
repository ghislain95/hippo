import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { EDIT } from './texts';

/** « Modifier », beside the heading of what the user wrote; `label` says what, for VoiceOver. */
export function EditLink({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      drop={null}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        justifyContent: 'center',
        minHeight: theme.sizes.target,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <ThemedText size="callout" color="accent">
        {EDIT}
      </ThemedText>
    </Pressable>
  );
}
