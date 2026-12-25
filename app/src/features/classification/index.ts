// The only entry of `features/classification` other features import for an item (item-fiche
// design D16): its sheets, opened by an item id. Corriger from the fiche and from the review,
// « Ranger » and the choice of the type from the header of the fiche.
import type { Href } from 'expo-router';

export { CorrectSheet } from './CorrectSheet';
export { ItemTypeSheet } from './FilingSheet';
export { FilingSheet } from './sheet/FilingSheet';
export { alsoIn, alsoInLabel } from './filingTexts';

/** The route of the Corriger sheet of an item: `/correct/<id>`, a formSheet above the tabs. */
export function correctionHref(itemId: string): Href {
  return `/correct/${encodeURIComponent(itemId)}`;
}

/** The route of « Ranger », the categories, the type and the tags of an item: `/filing/<id>`. */
export function filingHref(itemId: string): Href {
  return `/filing/${encodeURIComponent(itemId)}`;
}

/** The route of the choice of its type alone: `/item-type/<id>`. */
export function itemTypeHref(itemId: string): Href {
  return `/item-type/${encodeURIComponent(itemId)}`;
}
