// The rows of « Où la mettre » (category-card design D3). Pure.
import type { CategoryNode } from '@/features/offline/categoryTree';

import { placeChoices } from '../categoryChanges';
import { found } from '../fileSearch';
import type { ShownCategory } from '../tree/shownRows';
import { cardTexts } from './cardTexts';

export type CardRow =
  /** « Premier niveau ». */
  | { kind: 'first'; key: 'first'; chosen: boolean }
  /** A category it can go under; `found` out of its tree, which has to say where it is. */
  | { kind: 'place'; key: string; place: ShownCategory; chosen: boolean; found: boolean }
  /** The category itself, `depth` being how many are above it. */
  | { kind: 'self'; key: 'self'; depth: number };

/** Every place of the tree, unfolded, without the category nor those below it. */
export function placesOf(selfId: number | null, tree: CategoryNode[]): ShownCategory[] {
  return placeChoices(selfId, tree).map((row) => ({ ...row, unfolded: true }));
}

/** A place as it is told apart from the others: null is the first level. */
type Place = ShownCategory | null;

const nameOf = (place: Place) => (place === null ? cardTexts.firstLevel : place.category.name);

/** Whether a place has the name looked for, the one chosen included. */
export function isPlaceFound(places: readonly ShownCategory[], search: string): boolean {
  return found(search, [null, ...places], nameOf).length > 0;
}

/**
 * The rows shown: the first level, then the tree, the category right under its place; or, while something
 * is looked for, the one chosen with the category under it, then the places found. `parentId` is undefined
 * without a place.
 */
export function cardRows(
  places: readonly ShownCategory[],
  parentId: number | null | undefined,
  search: string,
): CardRow[] {
  const isChosen = (place: Place) => (place === null ? null : place.category.id) === parentId;
  const isSearch = search.trim() !== '';
  const rowOf = (place: Place): CardRow =>
    place === null
      ? { kind: 'first', key: 'first', chosen: isChosen(place) }
      : {
          kind: 'place',
          key: String(place.category.id),
          place,
          chosen: isChosen(place),
          found: isSearch,
        };
  const all: Place[] = [null, ...places];
  const others = all.filter((place) => !isChosen(place));
  const shown = isSearch ? [...all.filter(isChosen), ...found(search, others, nameOf)] : all;
  // Found out of its tree, a place is not set in.
  const depthUnder = (place: Place) => (place === null ? 0 : isSearch ? 1 : place.depth + 1);
  return shown.flatMap((place) =>
    isChosen(place)
      ? [rowOf(place), { kind: 'self', key: 'self', depth: depthUnder(place) }]
      : [rowOf(place)],
  );
}

/** How far from its place each row was before the category moved, in points; none for the others. */
export type Slides = ReadonlyMap<string, number>;

/**
 * Where each row comes from once the category has another place: the category from its old one, and the
 * rows it passed over by its height. `heightOf` a row never laid out is undefined; no way is longer than
 * `most`, the height of the window.
 */
export function slidesOf(
  before: readonly string[],
  after: readonly string[],
  heightOf: (key: string) => number | undefined,
  most: number,
): Slides {
  const [from, to] = [before.indexOf('self'), after.indexOf('self')];
  if (from === -1 || to === -1 || from === to) {
    return new Map();
  }
  const known = after.flatMap((key) => heightOf(key) ?? []);
  const usual = known.reduce((sum, height) => sum + height, 0) / Math.max(known.length, 1);
  const height = (key: string) => heightOf(key) ?? usual;
  const passed = from < to ? after.slice(from, to) : after.slice(to + 1, from + 1);
  const way = passed.reduce((sum, key) => sum + height(key), 0);
  const side = from < to ? 1 : -1;
  return new Map([
    ['self', -side * Math.min(way, most)],
    ...passed.map((key): [string, number] => [key, side * height('self')]),
  ]);
}
