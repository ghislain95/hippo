import type { ReactNode } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

type Props = {
  title: string;
  text?: string | null;
  /** What VoiceOver reads of it, when its title and its text do not say enough. */
  label?: string;
  children?: ReactNode;
};

/**
 * What a search ends with, in the place of « Arrêter la recherche »: VoiceOver goes to its title,
 * read with its text.
 */
export function ResultCard({ title, text = null, label, children }: Props) {
  const theme = useTheme();
  const head = useFocusWhen(true);
  return (
    <View
      style={{
        gap: theme.spacing.md,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.control,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View
        ref={head}
        accessible
        accessibilityLabel={label ?? [title, text].filter((part) => part !== null).join('. ')}
        style={{ gap: theme.spacing.xs }}
      >
        <ThemedText weight="semibold">{title}</ThemedText>
        {text === null ? null : (
          <ThemedText size="callout" color="textMuted">
            {text}
          </ThemedText>
        )}
      </View>
      {children}
    </View>
  );
}
