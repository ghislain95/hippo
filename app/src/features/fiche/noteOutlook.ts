import type { components } from '@/api/schema.gen';

import { noteOutlookTexts } from './texts';

type Item = components['schemas']['Item'];

/**
 * What becomes of a note once it is changed (RG-63, RG-155): a new analysis is offered where the
 * server would take one now; else it counts at the next one, or missed the one of tonight; the note
 * of a private item never leaves (RG-12), and no AI reads an item kept as a link (RG-125).
 */
export type NoteOutlook = 'offered' | 'next' | 'missed' | 'home' | 'never';

export function noteOutlookOf(
  item: Pick<Item, 'status' | 'is_private' | 'link_only'>,
  { offline }: { offline: boolean },
): NoteOutlook {
  if (item.is_private) {
    return 'home';
  }
  if (item.link_only) {
    return 'never';
  }
  if (item.status === 'submitted') {
    return 'missed';
  }
  return item.status === 'analyzed' && !offline ? 'offered' : 'next';
}

/** What the sheet says of it; null when a question will, or when there is nothing to wait for. */
export function noteOutlookText(outlook: NoteOutlook): string | null {
  return outlook === 'offered' || outlook === 'never' ? null : noteOutlookTexts[outlook];
}
