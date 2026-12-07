// The only entry of `features/classification` other features import for an item (item-fiche
// design D16): the Corriger sheet, opened by an item id, from the fiche and from the review.
import type { Href } from 'expo-router';

export { CorrectSheet } from './CorrectSheet';

/** The route of the Corriger sheet of an item: `/correct/<id>`, a formSheet above the tabs. */
export function correctionHref(itemId: string): Href {
  return `/correct/${encodeURIComponent(itemId)}`;
}
