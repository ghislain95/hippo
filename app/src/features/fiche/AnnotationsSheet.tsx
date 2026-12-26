import type { Href } from 'expo-router';

import { useItemWrites } from '@/features/offline/useItemWrites';
import { ThemedText } from '@/ui/ThemedText';

import { ItemTextSheet } from './ItemTextSheet';
import { annotationTexts } from './texts';
import { useItemText } from './useItemText';

/** The route of the annotations sheet of an item: a formSheet above the tabs. */
export function annotationsHref(itemId: string): Href {
  return { pathname: '/annotations/[id]', params: { id: itemId } };
}

/** The annotations sheet (F4, RG-78); a blank text clears them (RG-09). */
export function AnnotationsSheet({ itemId }: { itemId: string }) {
  const writes = useItemWrites();
  const sheet = useItemText(itemId, {
    textOf: ({ annotations }) => annotations,
    keep: ({ text }) => writes.setAnnotations(itemId, text),
  });
  return (
    <ItemTextSheet title={annotationTexts.title} sheet={sheet}>
      <ThemedText size="caption" color="textMuted">
        {annotationTexts.help}
      </ThemedText>
    </ItemTextSheet>
  );
}
