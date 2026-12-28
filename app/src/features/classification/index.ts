// The only entry of `features/classification` other features import for an item (item-fiche
// design D16): « Ranger », the one sheet that files it, opened by its id (filing-sheet design D1).
import type { Href } from 'expo-router';

import type { FilingKind } from './sheet/FilingKinds';

export { FilingSheet } from './sheet/FilingSheet';
export { alsoIn, alsoInLabel } from './filingTexts';

/** The route of « Ranger » for an item, a formSheet above the tabs: on its categories, or on `kind`. */
export function filingHref(itemId: string, kind?: FilingKind): Href {
  const path = `/filing/${encodeURIComponent(itemId)}` as const;
  return kind === undefined ? path : `${path}?kind=${kind}`;
}

/** The same sheet, on its categories, titled « Corriger »: for whatever has this name. */
export function correctHref(itemId: string): Href {
  return `/filing/${encodeURIComponent(itemId)}?as=correct`;
}
