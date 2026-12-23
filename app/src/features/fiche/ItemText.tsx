import type { components } from '@/api/schema.gen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor, useAnchorTitle } from './Anchor';
import { isShown, noteTexts } from './texts';

type Item = components['schemas']['Item'];

/**
 * The capture note of an item, or the text of a note item (RG-03), whole and selectable: the
 * fiche never cuts it (RG-45).
 */
export function ItemText({ item }: { item: Pick<Item, 'kind' | 'user_note'> }) {
  const theme = useTheme();
  if (!isShown(item.user_note)) {
    return null;
  }
  return (
    <Anchor
      id="note"
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <Heading title={item.kind === 'note' ? noteTexts.note : noteTexts.capture} />
      <ThemedText selectable>{item.user_note}</ThemedText>
    </Anchor>
  );
}

/** Its own component: the « Sommaire » finds it through the anchor around it. */
function Heading({ title }: { title: string }) {
  return (
    <ThemedText ref={useAnchorTitle()} size="callout" weight="semibold" accessibilityRole="header">
      {title}
    </ThemedText>
  );
}
