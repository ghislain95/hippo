import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { noteTexts } from './texts';

type Item = components['schemas']['Item'];

/**
 * The capture note of an item, or the text of a note item (RG-03), whole and selectable: the
 * fiche never cuts it (RG-45).
 */
export function ItemText({ item }: { item: Pick<Item, 'kind' | 'user_note'> }) {
  const theme = useTheme();
  const text = item.user_note?.trim() ? item.user_note : null;
  if (text === null) {
    return null;
  }
  return (
    <View
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <ThemedText size="callout" weight="semibold" accessibilityRole="header">
        {item.kind === 'note' ? noteTexts.note : noteTexts.capture}
      </ThemedText>
      <ThemedText selectable>{text}</ThemedText>
    </View>
  );
}
